'use client'

// Red alert banner for falls that arrive over SSE (DesignSystem.md §5.5).
// Lives in the AppShell, so it shows on every page, not only the dashboard.
import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, BellOff, HeartPulse, X } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import HeatmapModal from '@/components/falls/HeatmapModal'
import TestFallBadge from '@/components/falls/TestFallBadge'
import { formatConfidence, formatTime } from '@/lib/fall-display'

const SHOWN = 3
const ACTION =
  'inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface/80 px-4 text-sm font-semibold text-danger-strong shadow-card sm:h-10 sm:flex-none sm:text-xs'

export default function FallAlertBanner() {
  const { alerts, dismiss, dismissAll, ringing, silence, canReview } = useFallAlerts()
  const [viewing, setViewing] = useState(
    /** @type {import('@/lib/fall-events').FallEventItem | null} */ (null)
  )
  if (alerts.length === 0 && !viewing) return null

  return (
    <div className="mb-5 space-y-3" role="alert" aria-live="assertive">
      {ringing && (
        <button
          type="button"
          onClick={silence}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-danger text-sm font-bold text-on-danger shadow-card"
        >
          <BellOff className="size-5" />
          รับทราบ หยุดเสียงเตือน
        </button>
      )}
      {alerts.slice(0, SHOWN).map((a) => (
        <div
          key={a.id}
          className="glass relative flex animate-pop-in flex-wrap items-center gap-3 rounded-card !border-danger/30 !bg-danger/10 p-3.5 shadow-card sm:p-4"
        >
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger text-on-danger">
            <span className="absolute inset-0 animate-ping rounded-2xl bg-danger opacity-30" />
            <AlertTriangle className="relative size-5" />
          </span>
          <div className="min-w-0 flex-1 pr-8 sm:pr-0">
            <p className="text-sm font-bold text-danger-strong">
              พบการล้ม — {a.bathroom.name}, {a.bathroom.house.name}
              <TestFallBadge event={a} className="ml-2" />
            </p>
            <p className="mt-0.5 text-xs text-danger-strong">
              {formatTime(a.detectedAt)} · ความเชื่อมั่น {formatConfidence(a.confidence)}
            </p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            {canReview && (
              <Link href="/home/first-aid" onClick={silence} className={ACTION}>
                <HeartPulse className="size-4" />
                วิธีช่วยเหลือ
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                silence()
                setViewing(a)
              }}
              className={ACTION}
            >
              {canReview ? 'ยืนยันผล' : 'ดูรายละเอียด'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => dismiss(a.id)}
            className="absolute right-2 top-2 shrink-0 rounded-full p-2 text-danger-strong transition-transform sm:static hover:rotate-90 hover:bg-danger/15"
            aria-label="ปิดการแจ้งเตือนนี้"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      {alerts.length > SHOWN && (
        <p className="flex items-center justify-between px-1 text-xs text-danger-strong">
          และการล้มอีก {alerts.length - SHOWN} รายการ
          <button type="button" onClick={dismissAll} className="font-semibold hover:underline">
            ปิดทั้งหมด
          </button>
        </p>
      )}
      <HeatmapModal event={viewing} onClose={() => setViewing(null)} />
    </div>
  )
}
