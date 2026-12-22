// Fake fall events (WA-16, WU-2), until ai-service writes real ones. Used by
// seed-test-accounts.mjs, simulate-fall.mjs and the demo button (/api/simulate-fall).
//
// Each fake event gets a heatmap PNG at DATA_DIR/heatmaps/<yyyy-mm>/<id>.png, the
// same place and the same relative heatmap_path that ai-service will use
// (Design.md §7). model_version marks them (test-model-versions.mjs), so they can be
// found and removed again.

import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { TEST_MODEL_VERSION } from './test-model-versions.mjs'

const dataDir = () => path.resolve(process.env.DATA_DIR || './data')

/**
 * Insert one fake fall and write its heatmap. The fall_events trigger sends
 * NOTIFY, so open dashboards get it over SSE like a real one.
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{
 *   bathroomId: number, detectedAt: Date, confidence: number, seed: number,
 *   modelVersion?: string,
 *   inTransaction?: (tx: import('@prisma/client').Prisma.TransactionClient, id: number) => Promise<unknown>,
 * }} args  inTransaction: more writes that belong to the same change, e.g. the audit row
 */
export async function createTestFall(
  prisma,
  {
    bathroomId,
    detectedAt,
    confidence,
    seed,
    modelVersion = TEST_MODEL_VERSION,
    inTransaction = async () => {},
  }
) {
  const month = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
  }).format(detectedAt)
  // Insert first: the file name is the new id. The path is set in the same
  // transaction, so the NOTIFY (sent on commit) never sees a half-written row.
  return prisma.$transaction(async (tx) => {
    const event = await tx.fallEvent.create({
      data: {
        bathroomId,
        detectedAt,
        confidence,
        heatmapPath: 'pending',
        modelVersion,
        result: {
          label: 'fall',
          confidence,
          model: modelVersion,
          inference_ms: 400 + (seed % 7) * 60,
        },
      },
    })
    await inTransaction(tx, event.id)
    const rel = `heatmaps/${month}/${event.id}.png`
    const abs = path.join(dataDir(), ...rel.split('/'))
    await mkdir(path.dirname(abs), { recursive: true })
    await writeFile(abs, heatmapPng(seed))
    return tx.fallEvent.update({ where: { id: event.id }, data: { heatmapPath: rel } })
  })
}

/**
 * Remove every fake fall of one kind and its heatmap file. Real events are never touched.
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{
 *   modelVersion?: string,
 *   inTransaction?: (tx: import('@prisma/client').Prisma.TransactionClient, count: number) => Promise<unknown>,
 * }} [options]
 */
export async function removeTestFalls(
  prisma,
  { modelVersion = TEST_MODEL_VERSION, inTransaction = async () => {} } = {}
) {
  const old = await prisma.$transaction(async (tx) => {
    const rows = await tx.fallEvent.findMany({
      where: { modelVersion },
      select: { id: true, heatmapPath: true },
    })
    await tx.fallEvent.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } })
    await inTransaction(tx, rows.length)
    return rows
  })
  await Promise.all(
    old.map((e) => unlink(path.join(dataDir(), ...e.heatmapPath.split('/'))).catch(() => {}))
  )
  return old.length
}

// ---------------------------------------------------------------------------
// A small PNG that looks like a DAPD heatmap (time × Doppler), made with zlib only

const W = 192
const H = 128

/** Jet-like colormap, v in 0..1 → [r, g, b] */
function colormap(v) {
  const c = (x) => Math.round(255 * Math.max(0, Math.min(1, x)))
  return [c(1.5 - Math.abs(4 * v - 3)), c(1.5 - Math.abs(4 * v - 2)), c(1.5 - Math.abs(4 * v - 1))]
}

/** Deterministic pseudo-random numbers, so a seed always draws the same picture */
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 10000) / 10000
  }
}

/** @param {number} seed */
export function heatmapPng(seed) {
  const rand = rng(seed + 1)
  // A fall: a strong, short burst spread over many Doppler bins, plus some walking
  const blobs = [
    { x: 0.45 + rand() * 0.2, y: 0.5, sx: 0.05, sy: 0.32, a: 1 },
    { x: 0.2 + rand() * 0.1, y: 0.5 + (rand() - 0.5) * 0.2, sx: 0.12, sy: 0.08, a: 0.45 },
    { x: 0.8, y: 0.5, sx: 0.2, sy: 0.05, a: 0.25 },
  ]
  const raw = Buffer.alloc((W * 3 + 1) * H)
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0 // filter: none
    for (let x = 0; x < W; x++) {
      const u = x / W
      const v = y / H
      let val = 0.08 + rand() * 0.06
      for (const b of blobs) {
        val +=
          b.a * Math.exp(-((u - b.x) ** 2 / (2 * b.sx ** 2) + (v - b.y) ** 2 / (2 * b.sy ** 2)))
      }
      const [r, g, bl] = colormap(Math.min(1, val))
      const i = y * (W * 3 + 1) + 1 + x * 3
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = bl
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(H, 4)
  ihdr.writeUInt8(8, 8) // bit depth
  ihdr.writeUInt8(2, 9) // color type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** @param {string} type @param {Buffer} data */
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** @param {Buffer} buf */
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
