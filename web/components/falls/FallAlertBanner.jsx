'use client'

// Red alert banner for falls that arrive over SSE (DesignSystem.md §5.5).
// Lives in the AppShell, so it shows on every page, not only the dashboard.
import { useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import HeatmapModal from '@/components/falls/HeatmapModal'
import { formatConfidence, formatTime } from '@/lib/fall-display'

const SHOWN = 3

export default function FallAlertBanner() {
  const { alerts, dismiss, dismissAll } = useFallAlerts()
  const [viewing, setViewing] = useState(
    /** @type {import('@/lib/fall-events').FallEventItem | null} */ (null)
  )
  if (alerts.length === 0 && !viewing) return null

  return (
    <div className="mb-5 space-y-3" role="alert" aria-live="assertive">
      {alerts.slice(0, SHOWN).map((a) => (
        <div
          key={a.id}
          className="glass flex animate-pop-in items-center gap-3 rounded-card !border-danger/30 !bg-danger/10 p-3.5 shadow-card sm:p-4"
        >
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger text-on-danger">
            <span className="absolute inset-0 animate-ping rounded-2xl bg-danger opacity-30" />
            <AlertTriangle className="relative size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-danger-strong">
              พบการล้ม — {a.bathroom.name}, {a.bathroom.house.name}
            </p>
            <p className="mt-0.5 text-xs text-danger-strong">
              {formatTime(a.detectedAt)} · ความเชื่อมั่น {formatConfidence(a.confidence)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewing(a)}
            className="shrink-0 rounded-full bg-surface/80 px-3.5 py-2 text-xs font-semibold text-danger-strong shadow-card transition-transform hover:-translate-y-0.5"
          >
            ดู Heatmap
          </button>
          <button
            type="button"
            onClick={() => dismiss(a.id)}
            className="shrink-0 rounded-full p-2 text-danger-strong transition-transform hover:rotate-90 hover:bg-danger/15"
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
