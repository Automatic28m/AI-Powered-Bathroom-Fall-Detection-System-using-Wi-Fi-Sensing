// zod schema for GET /api/audit-logs (WA-17)
import { z } from 'zod'
import { searchSchema } from './common'

export const AUDIT_ACTIONS = /** @type {const} */ (['create', 'update', 'delete'])
export const AUDIT_ENTITY_TYPES = /** @type {const} */ ([
  'account',
  'house',
  'bathroom',
  'baseline',
  'bathroom_watcher',
])

// A calendar day in Bangkok time, "YYYY-MM-DD" (what <input type="date"> sends)
const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ไม่ถูกต้อง')
  .refine((s) => !Number.isNaN(new Date(`${s}T00:00:00+07:00`).getTime()), {
    message: 'วันที่ไม่ถูกต้อง',
  })

export const listAuditLogsQuerySchema = z
  .object({
    action: z.enum(AUDIT_ACTIONS).optional(),
    entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
    q: searchSchema,
    from: daySchema.optional(),
    to: daySchema.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด',
    path: ['to'],
  })

/**
 * Bangkok day range → UTC bounds: from = start of the first day, to = start of
 * the day after the last day (exclusive).
 * @param {string | undefined} from
 * @param {string | undefined} to
 */
export function bangkokDayRange(from, to) {
  const gte = from ? new Date(`${from}T00:00:00+07:00`) : undefined
  let lt
  if (to) {
    lt = new Date(`${to}T00:00:00+07:00`)
    lt.setUTCDate(lt.getUTCDate() + 1)
  }
  return { gte, lt }
}
