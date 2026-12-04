'use client'

// Sedap-style top bar: live connection status + clock, alert counters, user greeting and logout
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Bell, LogOut, Menu } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import { authClient } from '@/lib/auth-client'
import { apiRequest } from '@/lib/client-api'

/**
 * @param {{
 *   role: 'admin' | 'user',
 *   userName?: string,
 *   roleLabel?: string,
 *   onMenuOpen?: () => void,
 * }} props
 */
export default function Topbar({ role, userName = 'ผู้ใช้งาน', roleLabel = 'Admin', onMenuOpen }) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const { alerts, live } = useFallAlerts()
  const dueCount = useDueCalibrationCount(role === 'admin')

  async function handleSignOut() {
    setSigningOut(true)
    await authClient.signOut()
    router.replace('/login')
    router.refresh()
  }

  return (
    <header className="flex flex-wrap items-center gap-4 pb-6">
      {/* Mobile menu toggle */}
      <button
        type="button"
        onClick={onMenuOpen}
        className="flex size-11 items-center justify-center rounded-[14px] bg-white text-[#464255] shadow-[0_4px_8px_0_rgb(0_0_0/0.04)] lg:hidden"
        aria-label="เปิดเมนู"
      >
        <Menu className="size-5" />
      </button>

      {/* Live status + clock. No global search: each list page has its own search box. */}
      <LiveStatus live={live} />

      {/* Right actions */}
      <div className="ml-auto flex items-center gap-3 sm:gap-5">
        {/* New falls since this page opened (SSE) → fall history */}
        <Link
          href={role === 'admin' ? '/admin/falls' : '/home'}
          className="relative flex size-11 items-center justify-center rounded-[14px] bg-[#ff5b5b]/15 text-[#ff5b5b] transition-colors hover:bg-[#ff5b5b]/25"
          aria-label={`การล้มใหม่ ${alerts.length} รายการ`}
          title="การล้มใหม่"
        >
          <Bell className="size-5" />
          {alerts.length > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border-2 border-[#f3f2f7] bg-[#ff5b5b] text-[10px] font-bold text-white">
              {alerts.length > 9 ? '9+' : alerts.length}
            </span>
          )}
        </Link>

        {/* Bathrooms that need recalibration (WA-11), admins only */}
        {role === 'admin' && (
          <Link
            href="/admin/bathrooms"
            className="relative hidden size-11 items-center justify-center rounded-[14px] bg-[#f7c604]/15 text-[#d6ab00] transition-colors hover:bg-[#f7c604]/25 sm:flex"
            aria-label={`ห้องน้ำที่ควรปรับเทียบใหม่ ${dueCount} ห้อง`}
            title="ห้องน้ำที่ควรปรับเทียบใหม่"
          >
            <AlertTriangle className="size-5" />
            {dueCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border-2 border-[#f3f2f7] bg-[#f7c604] text-[10px] font-bold text-white">
                {dueCount > 9 ? '9+' : dueCount}
              </span>
            )}
          </Link>
        )}

        <span className="hidden h-10 w-px bg-[#d0d6de] sm:block" aria-hidden="true" />

        {/* User profile pill */}
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm text-[#464255]">
              สวัสดี, <span className="font-semibold">{userName}</span>
            </p>
            <p className="text-xs text-[#a3a3a3]">{roleLabel}</p>
          </div>
          <div className="flex size-11 items-center justify-center rounded-full bg-[#00b074] text-sm font-bold text-white shadow-sm">
            {userName.slice(0, 1).toUpperCase()}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex size-11 items-center justify-center rounded-[14px] border border-[#ebebeb] bg-white text-[#464255] transition-colors hover:bg-[#f3f2f7] disabled:opacity-50"
            aria-label="ออกจากระบบ"
            title="ออกจากระบบ"
          >
            <LogOut className="size-5" />
          </button>
        </div>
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
 * Whether new falls can reach this page right now, and the current Bangkok date
 * and time. "live" = this page's SSE stream is open AND the server is listening to
 * the database. It says nothing about the sensors (ESP32, gateway) or ai-service:
 * if they stop, no fall is written, and this still shows live.
 * @param {{ live: boolean }} props
 */
function LiveStatus({ live }) {
  const now = useNow()
  return (
    <div className="flex min-w-0 items-center gap-4">
      <span
        role="status"
        className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
          live ? 'bg-[#00b074]/15 text-[#009663]' : 'bg-[#f7c604]/15 text-[#d6ab00]'
        }`}
        title={
          live
            ? 'หน้านี้เชื่อมต่อกับเซิร์ฟเวอร์อยู่ จะเห็นการล้มใหม่ทันทีที่ระบบบันทึก (ไม่ได้บอกสถานะของเซนเซอร์)'
            : 'หน้านี้ยังไม่ได้รับแจ้งเตือนสด จะไม่เห็นการล้มใหม่จนกว่าจะเชื่อมต่อได้ (ลองใหม่อัตโนมัติ)'
        }
      >
        <span className="relative flex size-2">
          {live && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#00b074] opacity-60" />
          )}
          <span
            className={`relative inline-flex size-2 rounded-full ${live ? 'bg-[#00b074]' : 'bg-[#f7c604]'}`}
          />
        </span>
        <span className="hidden sm:inline">{live ? 'รับแจ้งเตือนสด' : 'กำลังเชื่อมต่อ…'}</span>
      </span>
      {now && (
        <time
          dateTime={now.toISOString()}
          className="hidden truncate text-sm text-[#464255] md:block"
          suppressHydrationWarning
        >
          {formatNow(now)}
        </time>
      )}
    </div>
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
