// Fall counts for the day × time matrix (WA-16, WU-2): Bangkok weekday × 6-hour slot. Shared by /api/stats/falls (admin, any house)
// and /api/me/stats/falls (a user, their own house only).
import { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { COUNTED_FALLS } from '@/lib/fall-events'
import { bangkokDayRange } from '@/lib/validators/common'
import { listFallEventsQuerySchema } from '@/lib/validators/fall-event'
import { TEST_MODEL_VERSIONS } from '@/prisma/test-model-versions.mjs'

/** "YYYY-MM-DD" of a moment, in Bangkok time */
export const bangkokDay = (/** @type {Date} */ d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d)

/** UTC moment when a Bangkok day starts @param {string} day */
export const startOfBangkokDay = (day) => new Date(`${day}T00:00:00+07:00`)

/**
 * The last `days` Bangkok days, today included, and when the first one starts.
 * @param {number} days
 */
export function bangkokPeriod(days) {
  const today = bangkokDay(new Date())
  const start = startOfBangkokDay(today)
  start.setUTCDate(start.getUTCDate() - (days - 1))
  // Bangkok has no daylight saving, so every day is exactly 24 h
  const dayList = Array.from({ length: days }, (_, i) =>
    bangkokDay(new Date(start.getTime() + i * 86_400_000 + 3_600_000))
  )
  return { today, start, dayList }
}

/**
 * @typedef {object} FallFilter
 * @property {Date} since          falls detected at or after this moment
 * @property {number} [houseId]    only this house (-1 matches nothing)
 * @property {number} [bathroomId] only this bathroom
 */

/** @param {FallFilter} f */
function whereOf({ since, houseId, bathroomId }) {
  const conds = [
    Prisma.sql`f.detected_at >= ${since}`,
    // Same rule as COUNTED_FALLS (lib/fall-events.js): false alarms don't count
    Prisma.sql`NOT EXISTS (SELECT 1 FROM fall_reviews r
      WHERE r.fall_event_id = f.id AND r.verdict = 'false_alarm')`,
  ]
  if (houseId !== undefined) conds.push(Prisma.sql`b.house_id = ${houseId}`)
  if (bathroomId !== undefined) conds.push(Prisma.sql`f.bathroom_id = ${bathroomId}`)
  return Prisma.join(conds, ' AND ')
}

/**
 * Falls per Bangkok day for the last `days` days, today included; a day with no falls is 0.
 * @param {number} days
 * @param {Omit<FallFilter, 'since'>} filter
 */
export async function fallsPerDay(days, filter) {
  const { start, dayList } = bangkokPeriod(days)
  /** @type {{ day: string, count: number }[]} */
  const rows = await db.$queryRaw`
    SELECT to_char(f.detected_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day,
           count(*)::int AS count
    FROM fall_events f JOIN bathrooms b ON b.id = f.bathroom_id
    WHERE ${whereOf({ since: start, ...filter })}
    GROUP BY 1`
  const byDay = new Map(rows.map((r) => [r.day, r.count]))
  return dayList.map((day) => ({ day, count: byDay.get(day) ?? 0 }))
}

/**
 * Falls by Bangkok weekday × 6-hour slot: 7 rows (Monday first) of 4 counts
 * (00–06, 06–12, 12–18, 18–24).
 * @param {FallFilter} filter
 */
export async function fallMatrix(filter) {
  // ISODOW: Monday 1 … Sunday 7; slot: hour div 6, 0 … 3
  /** @type {{ dow: number, slot: number, count: number }[]} */
  const rows = await db.$queryRaw`
    SELECT extract(isodow FROM f.detected_at AT TIME ZONE 'Asia/Bangkok')::int AS dow,
           extract(hour FROM f.detected_at AT TIME ZONE 'Asia/Bangkok')::int / 6 AS slot,
           count(*)::int AS count
    FROM fall_events f JOIN bathrooms b ON b.id = f.bathroom_id
    WHERE ${whereOf(filter)}
    GROUP BY 1, 2`
  const matrix = Array.from({ length: 7 }, () => Array(4).fill(0))
  for (const r of rows) matrix[r.dow - 1][r.slot] = r.count
  return matrix
}

/**
 * Ids of the falls on a Bangkok weekday (1 Monday … 7 Sunday) and/or in a 6-hour
 * slot (0 … 3), for the history filter behind a matrix cell. Fall events are few
 * (one row per real fall), so a plain id list is fine here.
 * @param {{ weekday?: number, slot?: number }} at
 */
export async function fallIdsAt({ weekday, slot }) {
  const conds = []
  if (weekday !== undefined) {
    conds.push(
      Prisma.sql`extract(isodow FROM detected_at AT TIME ZONE 'Asia/Bangkok')::int = ${weekday}`
    )
  }
  if (slot !== undefined) {
    conds.push(
      Prisma.sql`extract(hour FROM detected_at AT TIME ZONE 'Asia/Bangkok')::int / 6 = ${slot}`
    )
  }
  if (conds.length === 0) return null
  /** @type {{ id: number }[]} */
  const rows = await db.$queryRaw`
    SELECT id FROM fall_events WHERE ${Prisma.join(conds, ' AND ')}`
  return rows.map((r) => r.id)
}

/**
 * Read the filters of a fall list from its query string: ?houseId= &bathroomId=
 * &from= &to= &weekday= &slot= &counted=1 &real=1. Throws a ZodError on a bad value.
 * @param {URLSearchParams} params
 */
export function parseFallFilters(params) {
  const names = ['houseId', 'bathroomId', 'from', 'to', 'weekday', 'slot', 'counted', 'real']
  return listFallEventsQuerySchema.parse(
    Object.fromEntries(names.map((n) => [n, params.get(n) || undefined]))
  )
}

/**
 * The Prisma `where` of those filters, so the history, the CSV file and the report
 * always list the same falls.
 * @param {ReturnType<typeof parseFallFilters>} filters
 * @returns {Promise<import('@prisma/client').Prisma.FallEventWhereInput>}
 */
export async function fallFiltersWhere(filters) {
  const { houseId, bathroomId, from, to, weekday, slot, counted, real } = filters
  const { gte, lt } = bangkokDayRange(from, to)
  const ids = await fallIdsAt({ weekday, slot })
  return {
    AND: [
      houseId ? { bathroom: { houseId } } : {},
      bathroomId ? { bathroomId } : {},
      gte || lt ? { detectedAt: { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) } } : {},
      ids ? { id: { in: ids } } : {},
      counted ? COUNTED_FALLS : {},
      real ? { modelVersion: { notIn: TEST_MODEL_VERSIONS } } : {},
    ],
  }
}
