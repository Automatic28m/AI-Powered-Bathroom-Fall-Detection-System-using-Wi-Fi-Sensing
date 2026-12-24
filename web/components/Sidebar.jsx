'use client'

// Sidebar, the left part of the console. On desktop it folds to an icon rail; the choice is
// kept (lib/theme.js RAIL_KEY). On phones it is a drawer opened from the top bar (admins;
// users have BottomNav). A violet mark slides to the open page. New falls and due
// calibrations show as numbers. The signed-in user and logout sit at the bottom.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Bath,
  Building2,
  ChevronLeft,
  ClipboardList,
  Eye,
  History,
  House,
  LogOut,
  Users,
  X,
} from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import Logo from '@/components/Logo'
import { RAIL_KEY } from '@/lib/theme'
import { useSignOut } from '@/lib/use-sign-out'
import { USER_NAV } from '@/lib/user-nav'

/**
 * badge: which number to show on the item
 * @type {{ href: string, label: string, icon: React.ComponentType<{ className?: string }>, badge?: 'falls' | 'due' }[]}
 */
const ADMIN_NAV = [
  { href: '/admin', label: 'ภาพรวมระบบ', icon: House },
  { href: '/admin/falls', label: 'ประวัติการล้ม', icon: History, badge: 'falls' },
  { href: '/admin/accounts', label: 'บัญชีผู้ใช้งาน', icon: Users },
  { href: '/admin/houses', label: 'ข้อมูลบ้าน', icon: Building2 },
  { href: '/admin/bathrooms', label: 'ข้อมูลห้องน้ำ', icon: Bath, badge: 'due' },
  { href: '/admin/watchers', label: 'ผู้ติดตามห้องน้ำ', icon: Eye },
  { href: '/admin/audit-log', label: 'บันทึกการใช้งาน', icon: ClipboardList },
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
 *   badges?: { falls: number, due: number },
 * }} props
 */
export default function Sidebar({
  role,
  userName = 'ผู้ใช้งาน',
  roleLabel = '',
  open = false,
  onClose,
  badges = { falls: 0, due: 0 },
}) {
  const pathname = usePathname()
  const { signOut, signingOut } = useSignOut()
  const { live } = useFallAlerts()
  const navItems = role === 'admin' ? ADMIN_NAV : USER_NAV
  const activeIndex = navItems.findIndex((item) =>
    item.href === '/admin' || item.href === '/home'
      ? pathname === item.href
      : pathname.startsWith(item.href)
  )

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-[#030612]/60 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="hub-side" data-open={open || undefined} aria-label="เมนู">
        {/* Brand */}
        <div className="rail-center flex items-center gap-3 px-1.5">
          <Link
            href={role === 'admin' ? '/admin' : '/home'}
            className="min-w-0 flex-1"
            aria-label="FallSense หน้าหลัก"
          >
            <Logo />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-ink-subtle hover:bg-subtle hover:text-ink lg:hidden"
            aria-label="ปิดเมนู"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Navigation. Every item is 48px high with its gap, so the mark only needs the index. */}
        <nav className="relative mt-6" aria-label="เมนูหลัก">
          {activeIndex >= 0 && (
            <span
              className="hub-nav-mark"
              style={{ transform: `translateY(${activeIndex * 48}px)` }}
              aria-hidden="true"
            />
          )}
          {navItems.map((item, i) => {
            const Icon = item.icon
            const isActive = i === activeIndex
            const count = 'badge' in item && item.badge ? badges[item.badge] : 0
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`rail-center group relative mb-1 flex h-11 items-center gap-3.5 rounded-xl px-3.5 text-[15px] transition-colors duration-200 ${
                  isActive
                    ? 'font-semibold text-accent-strong'
                    : 'font-medium text-ink-subtle hover:bg-subtle hover:text-ink'
                }`}
              >
                <Icon className="size-[21px] shrink-0 stroke-[1.85] transition-transform duration-200 group-hover:scale-110" />
                <span className="rail-text whitespace-nowrap">{item.label}</span>
                {count > 0 && (
                  <span
                    key={count}
                    className={`hub-nav-badge ${
                      item.badge === 'falls'
                        ? 'bg-danger text-on-danger'
                        : 'bg-warning/20 text-warning-strong'
                    }`}
                  >
                    {count > 9 ? '9+' : count}
                    <span className="sr-only">
                      {item.badge === 'falls' ? ' การล้มใหม่' : ' ห้องควรปรับเทียบใหม่'}
                    </span>
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className="mt-auto pt-6">
          {/* Fold / unfold (desktop) */}
          <button
            type="button"
            onClick={toggleRail}
            className="rail-center mt-2 hidden h-11 w-full items-center gap-3.5 rounded-xl px-3.5 text-sm text-ink-subtle transition-colors hover:bg-subtle hover:text-ink lg:flex"
            aria-label="ย่อหรือขยายเมนู"
            title="ย่อ/ขยายเมนู"
          >
            <ChevronLeft className="rail-flip size-5 shrink-0" />
            <span className="rail-text whitespace-nowrap">ย่อเมนู</span>
          </button>

          {/* Signed-in user + logout */}
          <div className="rail-center mt-2 flex items-center gap-2.5 border-t border-line pl-1 pt-3">
            {/* The dot: "live" = this page's SSE stream is open AND the server listens to the
                database. It says nothing about the sensors or ai-service: if they stop, no
                fall is written, and this is still green. */}
            <span
              className="rail-hide hub-avatar"
              title={
                live
                  ? 'เชื่อมต่อสด จะเห็นการล้มใหม่ทันทีที่ระบบบันทึก (ไม่ได้บอกสถานะของเซนเซอร์)'
                  : 'ยังไม่ได้รับแจ้งเตือนสด กำลังเชื่อมต่อ…'
              }
            >
              {userName.slice(0, 1).toUpperCase()}
              <i data-live={live || undefined} />
              <span className="sr-only">{live ? 'เชื่อมต่อสด' : 'กำลังเชื่อมต่อ'}</span>
            </span>
            <div className="rail-text min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{userName}</p>
              <p className="truncate text-[13px] text-ink-subtle">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="flex size-9 shrink-0 items-center justify-center rounded-xl text-ink-subtle transition-colors hover:bg-danger/10 hover:text-danger-strong disabled:opacity-50"
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
            >
              <LogOut className="size-[18px]" />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
