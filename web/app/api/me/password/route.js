// /api/me/password: PUT { currentPassword, newPassword }. User only.
// Needs the current password (5 tries a minute), and logs out every other device.
import { headers } from 'next/headers'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { ApiError, readJson, withApi } from '@/lib/api'
import { writeAudit } from '@/lib/audit'
import { requireApiRole } from '@/lib/session'
import { changePasswordSchema } from '@/lib/validators/account'

const WINDOW_MS = 60_000
const MAX_TRIES = 5

// Wrong tries per account, in memory: the web runs as one container, and a restart
// only resets the minute. On globalThis so dev hot reloads keep it.
const g = /** @type {typeof globalThis & { passwordTries?: Map<number, number[]> }} */ (globalThis)
const tries = (g.passwordTries ??= new Map())

/** Count one try, or throw 429 when the account used up this minute's. @param {number} id */
function takeTry(id) {
  const now = Date.now()
  const recent = (tries.get(id) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_TRIES) {
    throw new ApiError(429, 'TOO_MANY_TRIES', 'ลองบ่อยเกินไป กรุณารอ 1 นาทีแล้วลองใหม่')
  }
  tries.set(id, [...recent, now])
}

export const PUT = withApi(async (request) => {
  const user = await requireApiRole('user')
  const { currentPassword, newPassword } = changePasswordSchema.parse(await readJson(request))
  takeTry(user.id)

  const credential = await db.authAccount.findFirst({
    where: { userId: user.id, providerId: 'credential' },
    select: { id: true, password: true },
  })
  const ok =
    credential?.password &&
    (await verifyPassword({ hash: credential.password, password: currentPassword }))
  if (!credential || !ok) {
    throw new ApiError(400, 'WRONG_PASSWORD', 'รหัสผ่านปัจจุบันไม่ถูกต้อง')
  }
  tries.delete(user.id)

  const session = await auth.api.getSession({ headers: await headers() })
  const password = await hashPassword(newPassword)
  await db.$transaction(async (tx) => {
    await tx.authAccount.update({ where: { id: credential.id }, data: { password } })
    await tx.session.deleteMany({
      where: { userId: user.id, NOT: { token: session?.session.token ?? '' } },
    })
    // Only that it changed, never the password itself
    await writeAudit(tx, user, 'update', 'account', user.id, {
      username: user.username,
      password: 'เปลี่ยนรหัสผ่าน',
    })
  })

  return new Response(null, { status: 204 })
})
