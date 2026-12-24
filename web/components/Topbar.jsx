'use client'

// Tools at the top right of every page, on the picture: desktop notifications, alarm sound,
// new-fall bell and the light/dark slider. Below lg it is a bar with the logo, and the menu
// button for admins. Whether the page is live shows on the user's dot in the Sidebar; only
// a lost connection shows here.
import Link from 'next/link'
import { Bell, BellRing, Menu, Volume2, VolumeX } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import { LogoMark } from '@/components/Logo'
import ThemeToggle from '@/components/ThemeToggle'

/** @param {{ role: 'admin' | 'user', onMenuOpen?: () => void }} props */
export default function Topbar({ role, onMenuOpen }) {
  const { alerts, live, soundOn, toggleSound, notifyPermission, requestNotify } = useFallAlerts()

  return (
    <header className="hub-top">
      {role === 'admin' && (
        <button
          type="button"
          onClick={onMenuOpen}
          className="icon-btn lg:hidden"
          aria-label="เปิดเมนู"
        >
          <Menu className="size-5" />
        </button>
      )}
      <span className="flex flex-1 items-center gap-2 lg:hidden">
        <LogoMark className="size-8" />
        <b className="hidden text-lg font-semibold text-ink min-[430px]:block">FallSense</b>
      </span>

      {/* The browser asks once, so only show this while undecided */}
      {notifyPermission === 'default' && (
        <button
          type="button"
          onClick={requestNotify}
          className="icon-btn hidden sm:flex"
          aria-label="เปิดการแจ้งเตือนบนหน้าจอคอมพิวเตอร์"
          title="เปิดการแจ้งเตือนบนหน้าจอ (เห็นได้แม้อยู่แท็บอื่น)"
        >
          <BellRing className="size-5" />
        </button>
      )}

      <button
        type="button"
        onClick={toggleSound}
        className={`icon-btn ${soundOn ? '' : 'text-ink-subtle'}`}
        aria-pressed={soundOn}
        aria-label={soundOn ? 'ปิดเสียงเตือนการล้ม' : 'เปิดเสียงเตือนการล้ม'}
        title={soundOn ? 'เสียงเตือนเปิดอยู่ (คลิกเพื่อปิด)' : 'เสียงเตือนปิดอยู่ (คลิกเพื่อเปิด)'}
      >
        {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
      </button>

      {/* New falls since this page opened (SSE) */}
      <Link
        href={role === 'admin' ? '/admin/falls' : '/home'}
        className="icon-btn"
        aria-label={`การล้มใหม่ ${alerts.length} รายการ`}
        title="การล้มใหม่"
      >
        <Bell className={`size-5 ${alerts.length > 0 ? 'hub-ring' : ''}`} />
        {alerts.length > 0 && (
          <span
            key={alerts.length}
            className="absolute -right-1 -top-1 grid h-5 min-w-5 animate-bump place-items-center rounded-full bg-danger px-1 text-xs font-semibold text-on-danger"
          >
            {alerts.length > 9 ? '9+' : alerts.length}
          </span>
        )}
      </Link>

      <ThemeToggle />

      {!live && (
        <span
          role="status"
          className="hub-offline"
          title="จะไม่เห็นการล้มใหม่จนกว่าจะเชื่อมต่อได้ (ลองใหม่อัตโนมัติ)"
        >
          ยังไม่ได้รับแจ้งเตือนสด กำลังเชื่อมต่อ…
        </span>
      )}
    </header>
  )
}
