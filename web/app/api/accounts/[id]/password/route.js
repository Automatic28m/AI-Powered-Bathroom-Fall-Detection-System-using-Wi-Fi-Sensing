// /api/accounts/:id/password: PUT { newPassword }. An admin sets a new password for a
// user who forgot theirs. Admin only, user accounts only. Logs the user out everywhere.
import { hashPassword } from 'better-auth/crypto'
import { db } from '@/lib/db'
import { ApiError, parseId, readJson, withApi } from '@/lib/api'
import { writeAudit } from '@/lib/audit'
import { requireApiRole } from '@/lib/session'
import { resetPasswordSchema } from '@/lib/validators/account'

export const PUT = withApi(async (request, { params }) => {
  const actor = await requireApiRole('admin')
  const id = parseId((await params).id)
  const { newPassword } = resetPasswordSchema.parse(await readJson(request))

  const target = await db.account.findUnique({
    where: { id },
    select: { role: true, username: true },
  })
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'ไม่พบบัญชีนี้')
  if (target.role !== 'user') {
    throw new ApiError(403, 'NOT_A_USER_ACCOUNT', 'ตั้งรหัสผ่านใหม่ได้เฉพาะบัญชีผู้ใช้งาน')
  }

  const password = await hashPassword(newPassword)
  await db.$transaction(async (tx) => {
    const { count } = await tx.authAccount.updateMany({
      where: { userId: id, providerId: 'credential' },
      data: { password },
    })
    if (count === 0) throw new ApiError(404, 'NOT_FOUND', 'บัญชีนี้ยังไม่มีรหัสผ่านในระบบ')
    await tx.session.deleteMany({ where: { userId: id } })
    // Only that it was reset, never the password itself
    await writeAudit(tx, actor, 'update', 'account', id, {
      username: target.username,
      password: 'ผู้ดูแลระบบตั้งรหัสผ่านใหม่',
    })
  })

  return new Response(null, { status: 204 })
})
