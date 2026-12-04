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
    <div className="mb-6 space-y-3" role="alert" aria-live="assertive">
      {alerts.slice(0, SHOWN).map((a) => (
        <div
          key={a.id}
          className="flex items-start gap-3 rounded-[14px] border border-[#ff5b5b]/30 bg-[#ff5b5b]/10 p-4 shadow-[0_4px_8px_0_rgb(0_0_0/0.04)]"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#e64545]" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#8f2a2a]">
              พบการล้ม — {a.bathroom.name}, {a.bathroom.house.name}
            </p>
            <p className="mt-0.5 text-xs text-[#e64545]">
              {formatTime(a.detectedAt)} · ความเชื่อมั่น {formatConfidence(a.confidence)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewing(a)}
            className="shrink-0 text-xs font-semibold text-[#e64545] hover:underline"
          >
            ดู Heatmap
          </button>
          <button
            type="button"
            onClick={() => dismiss(a.id)}
            className="-m-1 shrink-0 rounded-lg p-1 text-[#e64545] hover:bg-[#ff5b5b]/15"
            aria-label="ปิดการแจ้งเตือนนี้"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      {alerts.length > SHOWN && (
        <p className="flex items-center justify-between px-1 text-xs text-[#e64545]">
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
