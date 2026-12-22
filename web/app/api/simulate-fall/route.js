// /api/simulate-fall: POST { bathroomId } inserts one fake fall now, DELETE removes every
// simulated fall. For demos. Admin only, and only with ALLOW_FALL_SIMULATION=1
// (lib/simulation.js). Rows are marked model_version = 'simulated'.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ApiError, readJson, withApi } from '@/lib/api'
import { writeAudit } from '@/lib/audit'
import { requireApiRole } from '@/lib/session'
import { simulationAllowed } from '@/lib/simulation'
import { simulateFallSchema } from '@/lib/validators/fall-event'
import { createTestFall, removeTestFalls } from '@/prisma/test-falls.mjs'
import { SIMULATED_MODEL_VERSION } from '@/prisma/test-model-versions.mjs'

async function requireSimulation() {
  const actor = await requireApiRole('admin')
  if (!simulationAllowed()) {
    throw new ApiError(403, 'SIMULATION_OFF', 'เซิร์ฟเวอร์นี้ปิดการจำลองการล้มไว้')
  }
  return actor
}

export const POST = withApi(async (request) => {
  const actor = await requireSimulation()
  const { bathroomId } = simulateFallSchema.parse(await readJson(request))
  const bathroom = await db.bathroom.findUnique({
    where: { id: bathroomId },
    select: { name: true, house: { select: { name: true } } },
  })
  if (!bathroom) throw new ApiError(404, 'BATHROOM_NOT_FOUND', 'ไม่พบห้องน้ำที่เลือก')

  const event = await createTestFall(db, {
    bathroomId,
    detectedAt: new Date(),
    confidence: Math.round((0.75 + Math.random() * 0.23) * 100) / 100,
    seed: Date.now() % 100_000,
    modelVersion: SIMULATED_MODEL_VERSION,
    inTransaction: (tx, id) =>
      writeAudit(tx, actor, 'create', 'simulated_fall', id, {
        bathroomName: bathroom.name,
        houseName: bathroom.house.name,
      }),
  })
  return NextResponse.json({ id: event.id }, { status: 201 })
})

export const DELETE = withApi(async () => {
  const actor = await requireSimulation()
  const removed = await removeTestFalls(db, {
    modelVersion: SIMULATED_MODEL_VERSION,
    inTransaction: async (tx, count) => {
      if (count > 0) {
        await writeAudit(tx, actor, 'delete', 'simulated_fall', 'all', { removed: count })
      }
    },
  })
  return NextResponse.json({ removed })
})
