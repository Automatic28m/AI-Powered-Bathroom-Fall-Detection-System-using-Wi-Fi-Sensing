'use client'

// Floating glass sidebar (Crestly look). On desktop it folds to an icon rail with the
// round button on its edge; the choice is kept (lib/theme.js RAIL_KEY). On phones it is
// a drawer opened from the top bar. The signed-in user and logout sit at the bottom.
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Activity,
  Bell,
  Building2,
  ChevronLeft,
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
import { LogoMark, LogoText } from '@/components/Logo'
import { authClient } from '@/lib/auth-client'
import { RAIL_KEY } from '@/lib/theme'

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

function toggleRail() {
  const root = document.documentElement
  const folded = !root.hasAttribute('data-rail')
  root.toggleAttribute('data-rail', folded)
  try {
    localStorage.setItem(RAIL_KEY, folded ? '1' : '0')
  } catch {
    // Storage blocked: the sidebar still folds for this page
  }
}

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
      <div
        className={`fixed inset-0 z-40 bg-[#16142a]/35 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`fixed inset-y-0 left-0 z-50 w-[18.5rem] p-3.5 transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-auto lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <aside
          className="glass relative flex h-full flex-col rounded-card shadow-card"
          aria-label="Main navigation"
        >
          {/* Fold / unfold (desktop) */}
          <button
            type="button"
            onClick={toggleRail}
            className="glass absolute -right-3.5 top-8 z-10 hidden size-7 items-center justify-center rounded-full text-ink-subtle shadow-card transition-colors hover:text-ink lg:flex"
            aria-label="ย่อหรือขยายเมนู"
            title="ย่อ/ขยายเมนู"
          >
            <ChevronLeft className="rail-flip size-4" />
          </button>

          <div className="flex h-full flex-col overflow-y-auto overflow-x-hidden px-3 pb-4 pt-6">
            {/* Brand */}
            <div className="rail-center flex items-center gap-3 px-2">
              <Link href={role === 'admin' ? '/admin' : '/home'} aria-label="FallSense หน้าหลัก">
                <LogoMark className="size-10 transition-transform duration-300 hover:-rotate-6 hover:scale-105" />
              </Link>
              <div className="rail-text min-w-0 flex-1">
                <LogoText className="block text-xl leading-tight" />
                <span className="block truncate text-xs text-ink-subtle">
                  {role === 'admin' ? 'Admin Console' : 'ระบบตรวจจับการล้มด้วยคลื่นไวไฟ'}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1.5 text-ink-subtle hover:bg-subtle hover:text-ink lg:hidden"
                aria-label="ปิดเมนู"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Navigation */}
            <nav className="mt-8 flex-1 space-y-1">
              <p className="rail-text mb-2 whitespace-nowrap px-3 text-xs font-semibold text-ink-subtle">
                {role === 'admin' ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'}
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
                    title={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`rail-center group relative flex h-11 items-center gap-3 rounded-2xl px-3 text-sm transition-all duration-200 ${
                      isActive
                        ? 'bg-surface font-semibold text-ink shadow-card'
                        : 'font-medium text-ink-muted hover:bg-surface/60 hover:text-ink'
                    }`}
                  >
                    <Icon
                      className={`size-5 shrink-0 stroke-[1.85] transition-transform duration-200 group-hover:scale-110 ${
                        isActive ? 'text-accent' : ''
                      }`}
                    />
                    <span className="rail-text whitespace-nowrap">{item.label}</span>
                  </Link>
                )
              })}
            </nav>

            {/* Privacy note */}
            <div className="rail-hide mt-6 rounded-2xl bg-subtle/70 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Wifi className="size-4 text-info" />
                ไร้กล้อง · ไร้สายรัด
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-subtle">
                ตรวจจับการล้มจากสัญญาณ Wi-Fi CSI รักษาความเป็นส่วนตัว 100%
              </p>
            </div>

            {/* Signed-in user + logout */}
            <div className="rail-center mt-3 flex items-center gap-3 rounded-2xl bg-subtle/70 p-2.5">
              <span
                className="brand-gradient rail-hide flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-[#2b2540]"
                title={userName}
              >
                {userName.slice(0, 1).toUpperCase()}
              </span>
              <div className="rail-text min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{userName}</p>
                <p className="truncate text-xs text-ink-subtle">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-subtle transition-colors hover:bg-danger/10 hover:text-danger-strong disabled:opacity-50"
                aria-label="ออกจากระบบ"
                title="ออกจากระบบ"
              >
                <LogOut className="size-[18px]" />
              </button>
            </div>
            <p className="rail-hide mt-3 px-2 text-[11px] text-ink-subtle">
              © 2569 Computer Engineering, RMUTT
            </p>
          </div>
        </aside>
      </div>
    </>
  )
}
