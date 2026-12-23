// zod schemas for the fall event APIs (WA-16, WU-2)
import { z } from 'zod'
import { daySchema, idSchema, optionalTextSchema } from './common'

// A matrix cell: Bangkok weekday 1 (Monday) … 7 (Sunday), 6-hour slot 0 (00–06) … 3 (18–24)
const weekdaySchema = z.coerce.number().int().min(1, 'วันต้องเป็น 1–7').max(7, 'วันต้องเป็น 1–7')
const slotSchema = z.coerce.number().int().min(0, 'ช่วงเวลาต้องเป็น 0–3').max(3, 'ช่วงเวลาต้องเป็น 0–3')

// GET /api/fall-events
export const listFallEventsQuerySchema = z
  .object({
    houseId: idSchema.optional(),
    bathroomId: idSchema.optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
    weekday: weekdaySchema.optional(),
    slot: slotSchema.optional(),
    // counted=1: leave out false alarms, so a list matches the matrix and the tiles
    counted: z.literal('1').optional(),
    // real=1: leave out seeded and simulated falls, for the numbers in a report
    real: z.literal('1').optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด',
    path: ['to'],
  })

// The periods of the day × time matrix (Wireframes.md §2 "กรองช่วงเวลา"). 7 days stays
// because the project scope (§1.3.6) names it as the example; the longer ones show a pattern.
export const MATRIX_DAYS = /** @type {const} */ ([7, 14, 30])

const daysSchema = z.coerce
  .number()
  .refine((n) => /** @type {readonly number[]} */ (MATRIX_DAYS).includes(n), {
    message: `ช่วงเวลาต้องเป็น ${MATRIX_DAYS.join(', ')} วัน`,
  })
  .default(30)

// GET /api/stats/falls?days=30&houseId=&bathroomId= (the filters narrow the chart only)
export const fallStatsQuerySchema = z.object({
  days: daysSchema,
  houseId: idSchema.optional(),
  bathroomId: idSchema.optional(),
})

// GET /api/me/stats/falls?days=30 (the matrix of the user's own house)
export const myFallStatsQuerySchema = z.object({
  days: daysSchema,
})

// POST /api/simulate-fall
export const simulateFallSchema = z.object({ bathroomId: idSchema })

// PUT /api/fall-events/:id/review
export const fallReviewSchema = z.object({
  verdict: z.enum(['real', 'false_alarm'], { error: 'กรุณาเลือกว่าล้มจริงหรือแจ้งเตือนผิด' }),
  note: optionalTextSchema(500),
})

// PATCH /api/me/watchers/:bathroomId (WU-4)
export const updateMyWatcherSchema = z.object({
  alertsEnabled: z.boolean({ error: 'ต้องเป็น true หรือ false' }),
})
