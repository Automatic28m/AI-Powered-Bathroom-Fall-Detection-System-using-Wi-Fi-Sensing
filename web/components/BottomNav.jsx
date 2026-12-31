'use client'

// The user's menu on a phone: one big button per page (USER_NAV), always in reach of the
// thumb, so no drawer is needed. From lg up the sidebar takes over.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { USER_NAV } from '@/lib/user-nav'

export default function BottomNav() {
  const pathname = usePathname()
  const activeIndex = USER_NAV.findIndex((item) => item.href === pathname)
  return (
    <nav
      aria-label="เมนูหลัก"
      style={{ gridTemplateColumns: `repeat(${USER_NAV.length}, minmax(0, 1fr))` }}
      className="glass fixed inset-x-0 bottom-0 z-30 grid border-x-0 border-b-0 px-1 pb-[env(safe-area-inset-bottom)] shadow-pop lg:hidden"
    >
      {activeIndex >= 0 && (
        <span
          className="pointer-events-none absolute inset-y-0 left-1 transition-transform duration-300 ease-out"
          style={{
            width: `calc((100% - 0.5rem) / ${USER_NAV.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
          aria-hidden="true"
        >
          <span className="mx-auto block h-[3px] w-10 rounded-b-full [background:var(--violet)]" />
        </span>
      )}
      {USER_NAV.map(({ href, short, icon: Icon }) => {
        const active = pathname === href
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-xs ${
              active ? 'font-bold text-accent-strong' : 'font-medium text-ink-subtle'
            }`}
          >
            <span className={`rounded-full px-4 py-0.5 ${active ? 'bg-accent/15' : ''}`}>
              <Icon className="size-5" />
            </span>
            {short}
          </Link>
        )
      })}
    </nav>
  )
}
