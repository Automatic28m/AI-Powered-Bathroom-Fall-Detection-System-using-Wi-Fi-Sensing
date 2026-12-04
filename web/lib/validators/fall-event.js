// zod schemas for the fall event APIs (WA-16, WU-2)
import { z } from 'zod'
import { daySchema, idSchema } from './common'

// GET /api/fall-events
export const listFallEventsQuerySchema = z
  .object({
    houseId: idSchema.optional(),
    bathroomId: idSchema.optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด',
    path: ['to'],
  })

// The periods the dashboard chart offers (Wireframes.md §2 "กรองช่วงเวลา")
export const STATS_DAYS = /** @type {const} */ ([7, 14, 30])

// GET /api/stats/falls?days=7
export const fallStatsQuerySchema = z.object({
  days: z.coerce
    .number()
    .refine((n) => STATS_DAYS.includes(/** @type {any} */ (n)), {
      message: `ช่วงเวลาต้องเป็น ${STATS_DAYS.join(', ')} วัน`,
    })
    .default(7),
})

// PATCH /api/me/watchers/:bathroomId (WU-4)
export const updateMyWatcherSchema = z.object({
  alertsEnabled: z.boolean({ error: 'ต้องเป็น true หรือ false' }),
})
