'use client'

// "Midnight Sidebar": dark navy in light and dark mode, green inset bar on the active
// item, and the signed-in user with the logout button at the bottom.
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Activity,
  Bell,
  Building2,
  ClipboardList,
  Eye,
  History,
  Home,
  LogOut,
  ShowerHead,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import { authClient } from '@/lib/auth-client'

const ADMIN_NAV = [
  { href: '/admin', label: 'ภาพรวมระบบ', icon: Activity },
  { href: '/admin/falls', label: 'ประวัติการล้ม', icon: History },
  { href: '/admin/accounts', label: 'บัญชีผู้ใช้งาน', icon: Users },
  { href: '/admin/houses', label: 'ข้อมูลบ้าน', icon: Home },
  { href: '/admin/bathrooms', label: 'ข้อมูลห้องน้ำ', icon: ShowerHead },
  { href: '/admin/watchers', label: 'ผู้ติดตามห้องน้ำ', icon: Eye },
  { href: '/admin/audit-log', label: 'บันทึกการใช้งาน', icon: ClipboardList },
]

const USER_NAV = [
  { href: '/home', label: 'บ้านของฉัน', icon: Building2 },
  { href: '/home/alerts', label: 'ตั้งค่าการแจ้งเตือน', icon: Bell },
]

/**
 * @param {{
 *   role: 'admin' | 'user',
 *   userName?: string,
 *   roleLabel?: string,
 *   open?: boolean,
 *   onClose?: () => void,
 * }} props
 */
export default function Sidebar({
  role,
  userName = 'ผู้ใช้งาน',
  roleLabel = '',
  open = false,
  onClose,
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const navItems = role === 'admin' ? ADMIN_NAV : USER_NAV

  async function handleSignOut() {
    setSigningOut(true)
    await authClient.signOut()
    router.replace('/login')
    router.refresh()
  }

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-nav text-nav-text transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Main navigation"
      >
        <div className="flex h-full flex-col overflow-y-auto px-4 pb-5 pt-7">
          {/* Brand */}
          <div className="flex items-center gap-3 px-2">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
              <Wifi className="size-5" />
            </span>
            <Link
              href={role === 'admin' ? '/admin' : '/home'}
              className="min-w-0 flex-1 no-underline"
            >
              <span className="block font-brand text-xl font-bold leading-tight text-white">
                FallWatch
              </span>
              <span className="block truncate text-xs text-nav-muted">
                {role === 'admin' ? 'Admin Console' : 'ระบบตรวจจับการล้มด้วยคลื่นไวไฟ'}
              </span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-nav-muted hover:bg-nav-hover hover:text-white lg:hidden"
              aria-label="ปิดเมนู"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="mt-9 flex-1 space-y-1">
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-nav-muted">
              เมนูหลัก
            </p>
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive =
                item.href === '/admin' || item.href === '/home'
                  ? pathname === item.href
                  : pathname.startsWith(item.href)

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${
                    isActive
                      ? 'bg-nav-hover font-semibold text-white shadow-[inset_3px_0_0_#34d399]'
                      : 'font-medium text-nav-text hover:bg-nav-hover/60 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`size-5 shrink-0 stroke-[1.75] ${isActive ? 'text-emerald-400' : ''}`}
                  />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          {/* Privacy note */}
          <div className="mt-8 rounded-xl border border-white/10 p-4">
            <p className="flex items-center gap-2 text-xs font-semibold text-white">
              <Wifi className="size-4 text-emerald-400" />
              ไร้กล้อง · ไร้สายรัด
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-nav-muted">
              ตรวจจับการล้มจากสัญญาณ Wi-Fi CSI รักษาความเป็นส่วนตัว 100%
            </p>
          </div>

          {/* Signed-in user + logout */}
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-nav-hover p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
              {userName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{userName}</p>
              <p className="truncate text-xs text-nav-muted">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-nav-muted transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
            >
              <LogOut className="size-[18px]" />
            </button>
          </div>
          <p className="mt-3 px-2 text-[11px] text-nav-muted">© 2569 Computer Engineering, RMUTT</p>
        </div>
      </aside>
    </>
  )
}
