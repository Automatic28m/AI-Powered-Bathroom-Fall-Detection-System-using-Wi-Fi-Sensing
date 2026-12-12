// Login page — WU-1 (Mimo look): left, a rounded stage with the bathroom picture and the
// mascot, whose eyes follow the mouse; right, the login form. Light/dark like the app.
// No public sign-up. Admins create all accounts (Scope 1.3.6.1).
import { redirect } from 'next/navigation'
import { Check, ShieldCheck } from 'lucide-react'
import { LogoMark, LogoText } from '@/components/Logo'
import Mascot from '@/components/Mascot'
import ThemeToggle from '@/components/ThemeToggle'
import { getCurrentUser, HOME_BY_ROLE } from '@/lib/session'
import LoginForm from './LoginForm'

export const metadata = { title: 'เข้าสู่ระบบ — FallSense' }

const POINTS = ['ไร้กล้อง ไร้สายรัดข้อมือ', 'แจ้งเตือนผู้ติดตามทันทีที่ตรวจพบ', 'ดูภาพ DAPD ประกอบทุกเหตุการณ์']

export default async function LoginPage() {
  // Already logged in: go straight to the right dashboard
  const user = await getCurrentUser()
  if (user) redirect(HOME_BY_ROLE[user.role])

  return (
    <main className="relative grid min-h-dvh bg-[#faf8fe] p-3 dark:bg-page lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-3">
      <ThemeToggle className="absolute right-5 top-5 z-10 sm:right-7 sm:top-7" />

      {/* Left stage: the same bathroom picture as the app */}
      <aside className="relative hidden overflow-hidden rounded-[28px] shadow-pop lg:flex lg:flex-col">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: 'var(--scene-wash), var(--scene-image)' }}
          aria-hidden="true"
        />

        <div className="relative flex animate-rise-in items-center gap-3 p-10">
          <LogoMark className="size-11" />
          <LogoText className="text-2xl" />
        </div>

        {/* Floating status card */}
        <div className="glass absolute right-10 top-24 flex animate-[mascot-float_5s_ease-in-out_infinite] items-center gap-3 rounded-2xl px-4 py-3 shadow-card">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">เฝ้าระวังแบบเรียลไทม์</p>
            <p className="text-xs text-ink-subtle">ไร้กล้อง ไร้สายรัดข้อมือ</p>
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center">
          <Mascot followPointer className="w-52 xl:w-60" />
        </div>

        <div className="relative animate-rise-in p-10 pt-0 [animation-delay:120ms]">
          <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-accent-strong">
            <ShieldCheck className="size-4" />
            ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ
          </span>
          <h1 className="mt-4 max-w-lg font-brand text-4xl font-bold leading-[1.2] tracking-tight text-ink xl:text-[2.75rem]">
            เฝ้าระวังการล้มในห้องน้ำ <span className="text-gradient">แบบเรียลไทม์</span>
          </h1>
          <p className="mt-3 max-w-md text-base leading-relaxed text-ink-muted">
            วิเคราะห์สัญญาณ Wi-Fi CSI ด้วยปัญญาประดิษฐ์ (VLM) ไม่ใช้กล้องวงจรปิด และไม่จำเป็นต้องสวมใส่อุปกรณ์ติดตัว
          </p>
          <ul className="mt-5 flex flex-wrap gap-2 text-sm text-ink-muted">
            {POINTS.map((t) => (
              <li key={t} className="glass flex items-center gap-2 rounded-full px-3 py-1.5">
                <Check className="size-3.5 text-primary-strong" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Right: login form */}
      <section className="flex items-center justify-center px-3 py-16 sm:px-6">
        <div className="w-full max-w-[25rem] animate-rise-in">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <Mascot className="w-28" />
            <LogoText className="mt-2 text-3xl" />
            <p className="mt-1 text-xs text-ink-subtle">ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ</p>
          </div>

          <h2 className="font-brand text-3xl font-bold tracking-tight text-ink">เข้าสู่ระบบ</h2>
          <p className="mt-2 text-sm text-ink-subtle">กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่านเพื่อเข้าใช้งาน</p>

          <LoginForm />

          <p className="mt-6 rounded-2xl bg-subtle/80 px-4 py-3 text-center text-xs leading-relaxed text-ink-subtle">
            หากยังไม่มีบัญชี กรุณาติดต่อผู้ดูแลระบบเพื่อสร้างบัญชีผู้ใช้งาน
          </p>
          <p className="mt-8 text-center text-xs text-ink-subtle">
            © 2569 โครงงาน C2 — ภาควิชาวิศวกรรมคอมพิวเตอร์ มทร.ธัญบุรี
          </p>
        </div>
      </section>
    </main>
  )
}
