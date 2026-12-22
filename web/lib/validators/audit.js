// zod schema for GET /api/audit-logs (WA-17)
import { z } from 'zod'
import { bangkokDayRange, daySchema, searchSchema } from './common'

// Also used by the audit-log route
export { bangkokDayRange }

export const AUDIT_ACTIONS = /** @type {const} */ (['create', 'update', 'delete'])
export const AUDIT_ENTITY_TYPES = /** @type {const} */ ([
  'account',
  'house',
  'bathroom',
  'baseline',
  'bathroom_watcher',
  'fall_review',
  'simulated_fall',
])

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
