'use client'

// Top bar ("Glass Bathroom" theme): greeting with the Bangkok date and time, live
// connection status, alarm sound on/off, desktop notifications, light/dark toggle,
// new-fall bell and recalibration alert.
// Logout lives at the bottom of the Sidebar.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Bell, BellRing, Menu, Volume2, VolumeX } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import { LogoMark, LogoText } from '@/components/Logo'
import ThemeToggle from '@/components/ThemeToggle'
import { apiRequest } from '@/lib/client-api'

const ICON_BTN = 'icon-btn'

/**
 * @param {{
 *   role: 'admin' | 'user',
 *   userName?: string,
 *   onMenuOpen?: () => void,
 * }} props
 */
export default function Topbar({ role, userName = 'ผู้ใช้งาน', onMenuOpen }) {
  const { alerts, live, soundOn, toggleSound, notifyPermission, requestNotify } = useFallAlerts()
  const dueCount = useDueCalibrationCount(role === 'admin')
  const now = useNow()

  return (
    <header className="flex items-center gap-2.5 pb-4 sm:gap-4 sm:pb-5">
      {/* Phone: admins open the menu drawer; users have the bottom menu instead */}
      {role === 'admin' ? (
        <button
          type="button"
          onClick={onMenuOpen}
          className={`${ICON_BTN} text-ink-muted lg:hidden`}
          aria-label="เปิดเมนู"
        >
          <Menu className="size-5" />
        </button>
      ) : (
        <LogoMark className="size-10 shrink-0 lg:hidden" />
      )}

      {/* Greeting + Bangkok date/time. No global search: each list page has its own. */}
      <div className="hidden min-w-0 sm:block">
        <p
          className="truncate text-xs font-medium text-ink-subtle sm:text-sm"
          suppressHydrationWarning
        >
          {now ? formatNow(now) : ' '}
        </p>
        <p className="truncate font-brand text-lg font-bold tracking-tight text-ink sm:text-xl">
          สวัสดี, {userName.split(' ')[0]}
        </p>
      </div>

      {/* Right actions */}
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <LiveStatus live={live} />

        {/* Desktop notifications: the browser asks once, so only show while undecided */}
        {notifyPermission === 'default' && (
          <button
            type="button"
            onClick={requestNotify}
            className={`${ICON_BTN} hidden text-info sm:flex`}
            aria-label="เปิดการแจ้งเตือนบนหน้าจอคอมพิวเตอร์"
            title="เปิดการแจ้งเตือนบนหน้าจอ (เห็นได้แม้อยู่แท็บอื่น)"
          >
            <BellRing className="size-5" />
            <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-surface bg-info" />
          </button>
        )}

        {/* Alarm sound on a new fall */}
        <button
          type="button"
          onClick={toggleSound}
          className={`${ICON_BTN} ${soundOn ? 'text-ink' : 'text-ink-subtle'}`}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'ปิดเสียงเตือนการล้ม' : 'เปิดเสียงเตือนการล้ม'}
          title={soundOn ? 'เสียงเตือนเปิดอยู่ (คลิกเพื่อปิด)' : 'เสียงเตือนปิดอยู่ (คลิกเพื่อเปิด)'}
        >
          {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        </button>

        <ThemeToggle />

        {/* New falls since this page opened (SSE) → fall history */}
        <Link
          href={role === 'admin' ? '/admin/falls' : '/home'}
          className={`${ICON_BTN} text-ink`}
          aria-label={`การล้มใหม่ ${alerts.length} รายการ`}
          title="การล้มใหม่"
        >
          <Bell
            className={`size-5 ${alerts.length > 0 ? 'origin-top animate-[mascot-wiggle_700ms_ease-in-out_2]' : ''}`}
          />
          {alerts.length > 0 && (
            <span
              key={alerts.length}
              className="absolute -right-1.5 -top-1.5 flex size-5 animate-bump items-center justify-center rounded-full border-2 border-surface bg-danger text-[10px] font-bold text-on-danger"
            >
              {alerts.length > 9 ? '9+' : alerts.length}
            </span>
          )}
        </Link>

        {/* Bathrooms that need recalibration (WA-11), admins only */}
        {role === 'admin' && (
          <Link
            href="/admin/bathrooms"
            className={`${ICON_BTN} hidden text-warning-strong sm:flex`}
            aria-label={`ห้องน้ำที่ควรปรับเทียบใหม่ ${dueCount} ห้อง`}
            title="ห้องน้ำที่ควรปรับเทียบใหม่"
          >
            <AlertTriangle className="size-5" />
            {dueCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border-2 border-surface bg-warning text-[10px] font-bold text-[#2a1d00]">
                {dueCount > 9 ? '9+' : dueCount}
              </span>
            )}
          </Link>
        )}
      </div>
    </header>
  )
}

/**
 * Number of bathrooms whose calibration is due (WA-11), loaded once per page.
 * @param {boolean} enabled  only admins can read the stats API
 */
function useDueCalibrationCount(enabled) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false
    apiRequest('/api/stats/falls?days=7').then((res) => {
      if (!cancelled && res.ok) setCount(res.data.calibration.due)
    })
    return () => {
      cancelled = true
    }
  }, [enabled])
  return count
}

/**
 * Whether new falls can reach this page right now. "live" = this page's SSE stream is
 * open AND the server is listening to the database. It says nothing about the sensors
 * (ESP32, gateway) or ai-service: if they stop, no fall is written, and this still shows live.
 * @param {{ live: boolean }} props
 */
function LiveStatus({ live }) {
  return (
    <span
      role="status"
      className={`glass inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold shadow-card transition-colors sm:text-sm ${
        live ? 'text-primary-strong' : 'text-warning-strong'
      }`}
      title={
        live
          ? 'หน้านี้เชื่อมต่อกับเซิร์ฟเวอร์อยู่ จะเห็นการล้มใหม่ทันทีที่ระบบบันทึก (ไม่ได้บอกสถานะของเซนเซอร์)'
          : 'หน้านี้ยังไม่ได้รับแจ้งเตือนสด จะไม่เห็นการล้มใหม่จนกว่าจะเชื่อมต่อได้ (ลองใหม่อัตโนมัติ)'
      }
    >
      <span className="relative flex size-2">
        {live && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
        )}
        <span
          className={`relative inline-flex size-2 rounded-full ${live ? 'bg-primary' : 'bg-warning'}`}
        />
      </span>
      <span className="sr-only md:not-sr-only">{live ? 'เชื่อมต่อสด' : 'กำลังเชื่อมต่อ…'}</span>
    </span>
  )
}

/** "อังคาร 1 ธ.ค. 2569 · 14:32 น." in Bangkok time @param {Date} d */
function formatNow(d) {
  const date = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
  const time = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
  return `${date.replace(/^วัน/, '')} · ${time} น.`
}

/**
 * The current time, updated at the start of each minute. null on the server and
 * before the first render in the browser, so server and browser HTML match.
 */
function useNow() {
  const [now, setNow] = useState(/** @type {Date | null} */ (null))
  useEffect(() => {
    /** @type {ReturnType<typeof setTimeout>} */
    let timer
    const tick = () => {
      const d = new Date()
      setNow(d)
      timer = setTimeout(tick, 60_000 - (d.getTime() % 60_000) + 50)
    }
    tick()
    return () => clearTimeout(timer)
  }, [])
  return now
}
