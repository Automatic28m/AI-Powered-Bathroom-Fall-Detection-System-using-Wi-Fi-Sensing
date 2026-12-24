// Login page — WU-1 ("Night Hub" theme): the form on the left of the console, the moving
// bathroom picture on the right. No public sign-up. Admins create all accounts
// (Scope 1.3.6.1).
import { redirect } from 'next/navigation'
import { EyeOff, Mail, Wifi } from 'lucide-react'
import RoomStage from '@/components/hub/RoomStage'
import Logo from '@/components/Logo'
import ThemeToggle from '@/components/ThemeToggle'
import { getCurrentUser, HOME_BY_ROLE } from '@/lib/session'
import LoginForm from './LoginForm'

export const metadata = { title: 'เข้าสู่ระบบ — FallSense' }

const POINTS = [
  { icon: EyeOff, text: 'ไม่ใช้กล้อง' },
  { icon: Wifi, text: 'ตรวจจับจากสัญญาณ Wi-Fi' },
  { icon: Mail, text: 'แจ้งผู้ติดตามทางอีเมล' },
]

export default async function LoginPage() {
  // Already logged in: go straight to the right dashboard
  const user = await getCurrentUser()
  if (user) redirect(HOME_BY_ROLE[user.role])

  return (
    <div className="hub-outer">
      <div className="hub-frame">
        <main className="hub-app hub-login">
          <section className="hub-login-form">
            <Logo className="hidden lg:inline-flex" />
            <div className="stagger w-full py-6">
              <h1 className="text-[2.375rem] font-medium leading-tight text-ink">เข้าสู่ระบบ</h1>
              <p className="mt-1 text-ink-subtle">ใช้บัญชีที่ผู้ดูแลระบบสร้างให้</p>
              <LoginForm />
            </div>
            <p className="text-sm text-ink-subtle">ยังไม่มีบัญชี กรุณาติดต่อผู้ดูแลระบบ</p>
          </section>

          <aside className="hub-login-view">
            <RoomStage view="suite" beam="ok" className="hub-stage-login" />
            <Logo className="absolute left-5 top-4 lg:hidden" />
            <div className="absolute right-4 top-4 z-10">
              <ThemeToggle />
            </div>
            <div className="hub-login-text stagger">
              <h2>รู้ทันทีเมื่อมีคนล้มในห้องน้ำ</h2>
              <ul className="hidden flex-wrap gap-2 lg:flex">
                {POINTS.map(({ icon: Icon, text }) => (
                  <li key={text} className="hub-chip">
                    <Icon className="size-[17px]" />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </main>
      </div>
    </div>
  )
}
