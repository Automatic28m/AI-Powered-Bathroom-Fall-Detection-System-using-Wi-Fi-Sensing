// What the CSV file and the printed report say about a list of falls
import { isTestFall } from '@/lib/fall-display'

const VERDICT_TEXT = { real: 'ล้มจริง', false_alarm: 'แจ้งเตือนผิด' }

/** @param {import('@/lib/fall-events').FallEventItem} e */
export const verdictText = (e) => (e.review ? VERDICT_TEXT[e.review.verdict] : 'รอยืนยัน')

/** "2026-12-20 14:32:01" in Bangkok time: sorts and parses in Excel and pandas @param {Date | string} d */
const csvTime = (d) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(d))

/**
 * One CSV cell. A text that starts like a formula gets a ' in front, because Excel would
 * run it (names and notes are typed by users).
 * @param {unknown} value
 */
function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^\s*[=+\-@]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** @type {[string, (e: import('@/lib/fall-events').FallEventItem) => unknown][]} */
const CSV_COLUMNS = [
  ['รหัสเหตุการณ์', (e) => e.id],
  ['วันเวลา (เวลาไทย)', (e) => csvTime(e.detectedAt)],
  ['บ้าน', (e) => e.bathroom.house.name],
  ['ห้องน้ำ', (e) => e.bathroom.name],
  ['ความเชื่อมั่น AI (0-1)', (e) => e.confidence],
  ['ผลตรวจสอบ', verdictText],
  ['หมายเหตุ', (e) => e.review?.note],
  ['ผู้ยืนยัน', (e) => e.review?.reviewedBy?.fullName],
  ['เวลาที่ยืนยัน', (e) => (e.review ? csvTime(e.review.updatedAt) : '')],
  ['รุ่นโมเดล', (e) => e.modelVersion],
  ['เวลาประมวลผล (ms)', (e) => e.result?.inference_ms],
  ['ชนิดข้อมูล', (e) => (isTestFall(e) ? 'ทดสอบ' : 'ระบบตรวจจับ')],
]

/**
 * The falls as CSV. Starts with a BOM, or Excel shows Thai text as garbage.
 * @param {import('@/lib/fall-events').FallEventItem[]} falls
 */
export function fallsToCsv(falls) {
  const rows = [
    CSV_COLUMNS.map(([title]) => title),
    ...falls.map((e) => CSV_COLUMNS.map(([, valueOf]) => valueOf(e))),
  ]
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`
}

const newCounts = () => ({ total: 0, real: 0, falseAlarm: 0, pending: 0 })

/**
 * Totals, totals per bathroom (most falls first) and the 7 × 4 matrix of the falls that
 * are not false alarms.
 * @param {import('@/lib/fall-events').FallEventItem[]} falls
 */
export function summariseFalls(falls) {
  const totals = newCounts()
  /** @type {Map<number, ReturnType<typeof newCounts> & { id: number, house: string, bathroom: string }>} */
  const byBathroom = new Map()
  const matrix = Array.from({ length: 7 }, () => Array(4).fill(0))
  for (const e of falls) {
    let room = byBathroom.get(e.bathroom.id)
    if (!room) {
      room = {
        ...newCounts(),
        id: e.bathroom.id,
        house: e.bathroom.house.name,
        bathroom: e.bathroom.name,
      }
      byBathroom.set(e.bathroom.id, room)
    }
    const key = !e.review ? 'pending' : e.review.verdict === 'real' ? 'real' : 'falseAlarm'
    for (const c of [totals, room]) {
      c.total += 1
      c[key] += 1
    }
    if (key !== 'falseAlarm') {
      // Bangkok is UTC+7 all year
      const bkk = new Date(new Date(e.detectedAt).getTime() + 7 * 3_600_000)
      matrix[(bkk.getUTCDay() + 6) % 7][Math.floor(bkk.getUTCHours() / 6)] += 1
    }
  }
  return {
    totals,
    matrix,
    bathrooms: [...byBathroom.values()].sort((a, b) => b.total - a.total),
    testCount: falls.filter(isTestFall).length,
  }
}
