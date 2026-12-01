// zod pieces shared by several validators
import { z } from 'zod'

/** A positive integer id, from JSON or from a query/form string. */
export const idSchema = z.coerce
  .number({ error: 'ต้องเป็นตัวเลข' })
  .int('ต้องเป็นตัวเลข')
  .positive('ต้องเป็นตัวเลข')

/** Optional free-text search box (?q=). */
export const searchSchema = z.string().trim().max(100).optional()

/**
 * An optional update object must change at least one field.
 * @param {Record<string, unknown>} obj
 */
export const hasAnyField = (obj) => Object.values(obj).some((v) => v !== undefined)

// A calendar day in Bangkok time, "YYYY-MM-DD" (what <input type="date"> sends)
export const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ไม่ถูกต้อง')
  .refine((s) => !Number.isNaN(new Date(`${s}T00:00:00+07:00`).getTime()), {
    message: 'วันที่ไม่ถูกต้อง',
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
