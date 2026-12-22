// zod schemas for /api/accounts (WA-1, WA-3, WA-5)
import { z } from 'zod'
import { hasAnyField, textSchema } from './common'

// Same rule as the Better Auth username plugin, so every account can log in.
// Stored lowercase.
export const usernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.]{3,30}$/, 'ใช้ a-z, 0-9, _ หรือ . ความยาว 3–30 ตัวอักษร')
  .transform((s) => s.toLowerCase())

// Thai phone numbers: 0 + 8–9 digits. Spaces and dashes are removed.
const phoneSchema = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^0\d{8,9}$/, 'เบอร์โทรศัพท์ไม่ถูกต้อง'))

const baseAccount = {
  username: usernameSchema,
  password: z.string().min(8, 'รหัสผ่านอย่างน้อย 8 ตัวอักษร').max(128),
  fullName: textSchema('กรุณากรอกชื่อ-นามสกุล', 120),
  phone: phoneSchema,
  email: z.email('อีเมลไม่ถูกต้อง').transform((s) => s.toLowerCase()),
}

// WA-1 admin: username, password, full name, phone, email
// WA-3 user:  same + address
export const createAccountSchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('admin'), ...baseAccount }),
  z.object({
    role: z.literal('user'),
    ...baseAccount,
    address: textSchema('กรุณากรอกที่อยู่', 300),
  }),
])

// PATCH /api/me/profile: what a user may change about themselves. The username stays:
// it is how admins and the audit log name the account.
export const updateProfileSchema = z.object({
  fullName: baseAccount.fullName,
  phone: baseAccount.phone,
  email: baseAccount.email,
  address: textSchema('กรุณากรอกที่อยู่', 300),
})

// PATCH /api/accounts/:id: turn a user account on or off (WA-5), or correct its details
export const updateAccountSchema = updateProfileSchema
  .extend({ isActive: z.boolean() })
  .partial()
  .refine(hasAnyField, { message: 'ไม่มีข้อมูลที่ต้องแก้ไข' })

// PUT /api/accounts/:id/password: an admin sets a new password for a user
export const resetPasswordSchema = z.object({ newPassword: baseAccount.password })

// PUT /api/me/password
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน').max(128),
    newPassword: baseAccount.password,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม',
    path: ['newPassword'],
  })

export const listAccountsQuerySchema = z.object({
  role: z.enum(['admin', 'user']).optional(),
  q: z.string().trim().max(100).optional(),
})
