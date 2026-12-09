// Login page — WU-1: split screen, navy brand panel + login card (light/dark)
// No public sign-up. Admins create all accounts (Scope 1.3.6.1).
import { redirect } from 'next/navigation'
import { Check, Wifi } from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import { getCurrentUser, HOME_BY_ROLE } from '@/lib/session'
import LoginForm from './LoginForm'

export const metadata = { title: 'เข้าสู่ระบบ — FallWatch.' }

export default async function LoginPage() {
  // Already logged in: go straight to the right dashboard
  const user = await getCurrentUser()
  if (user) redirect(HOME_BY_ROLE[user.role])

  return (
    <main className="relative grid min-h-dvh bg-page lg:grid-cols-[minmax(0,34rem)_1fr]">
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />

      {/* Left brand panel: same navy as the app sidebar */}
      <aside className="relative hidden overflow-hidden bg-nav px-14 py-12 text-white lg:flex lg:flex-col">
        <span
          className="absolute -right-24 -top-24 size-80 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <span
          className="absolute -right-8 -top-8 size-48 rounded-full border border-white/10"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary">
            <Wifi className="size-6" />
          </span>
          <div>
            <span className="block font-brand text-3xl font-bold leading-none tracking-tight">
              FallWatch
            </span>
            <span className="mt-1 block text-sm text-nav-muted">
              ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ
            </span>
          </div>
        </div>

        <div className="relative my-auto max-w-md">
          <h1 className="text-3xl font-semibold leading-snug">
            เฝ้าระวังแบบเรียลไทม์
            <br />
            <span className="text-emerald-400">รักษาความเป็นส่วนตัว 100%</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-nav-text">
            วิเคราะห์สัญญาณ Wi-Fi CSI ด้วยปัญญาประดิษฐ์ (VLM) ไม่ใช้กล้องวงจรปิด และไม่จำเป็นต้องสวมใส่อุปกรณ์ติดตัว
          </p>
          <ul className="mt-8 space-y-3 text-sm text-nav-text">
            {['ไร้กล้อง ไร้สายรัดข้อมือ', 'แจ้งเตือนผู้ติดตามทันทีที่ตรวจพบ', 'ดูภาพ DAPD ประกอบทุกเหตุการณ์'].map(
              (t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="flex size-6 items-center justify-center rounded-full bg-white/10">
                    <Check className="size-3.5 text-emerald-400" />
                  </span>
                  {t}
                </li>
              )
            )}
          </ul>
        </div>

        <p className="relative text-xs text-nav-muted">
          © 2569 โครงงาน C2 — ภาควิชาวิศวกรรมคอมพิวเตอร์ มทร.ธัญบุรี
        </p>
      </aside>

      {/* Right login card */}
      <section className="flex items-center justify-center px-4 py-16 sm:px-6">
        <div className="w-full max-w-[28rem]">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-nav text-emerald-400">
              <Wifi className="size-6" />
            </span>
            <span className="mt-3 font-brand text-3xl font-bold tracking-tight text-ink">
              FallWatch
            </span>
            <p className="mt-1 text-xs text-ink-subtle">ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ</p>
          </div>

          <div className="sedap-card p-8">
            <h2 className="text-2xl font-bold text-ink">เข้าสู่ระบบ</h2>
            <p className="mt-1.5 text-sm text-ink-subtle">
              กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่านเพื่อเข้าใช้งาน
            </p>

            <LoginForm />

            <p className="mt-6 text-center text-xs text-ink-subtle">
              หากยังไม่มีบัญชี กรุณาติดต่อผู้ดูแลระบบเพื่อสร้างบัญชีผู้ใช้งาน
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
