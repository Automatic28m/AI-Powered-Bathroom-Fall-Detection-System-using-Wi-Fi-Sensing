'use client'

// Red alert banner for falls that arrive over SSE (DesignSystem.md §5.5).
// Lives in the AppShell, so it shows on every page, not only the dashboard.
import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, BellOff, X } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import HeatmapModal from '@/components/falls/HeatmapModal'
import TestFallBadge from '@/components/falls/TestFallBadge'
import { formatConfidence, formatTime } from '@/lib/fall-display'

const SHOWN = 3
export default function FallAlertBanner() {
  const { alerts, dismiss, dismissAll, ringing, silence, canReview } = useFallAlerts()
  const [viewing, setViewing] = useState(
    /** @type {import('@/lib/fall-events').FallEventItem | null} */ (null)
  )
  if (alerts.length === 0 && !viewing) return null

  return (
    <div className="space-y-2" role="alert" aria-live="assertive">
      {alerts.slice(0, SHOWN).map((a, i) => (
        <div key={a.id} className="hub-alert">
          <AlertTriangle className="hub-alert-icon size-[26px] shrink-0" />
          <div className="min-w-0 flex-1 basis-48 leading-snug">
            <p className="text-[17px] font-semibold">
              พบการล้ม {a.bathroom.name}, {a.bathroom.house.name}
              <TestFallBadge event={a} className="ml-2 align-middle" />
            </p>
            <p className="text-sm">
              {formatTime(a.detectedAt)} ความเชื่อมั่น {formatConfidence(a.confidence)}
            </p>
          </div>
          <div className="hub-alert-acts">
            {/* One alarm rings for all of them, so one button stops it */}
            {ringing && i === 0 && (
              <button type="button" onClick={silence}>
                <BellOff className="size-[18px]" />
                รับทราบ หยุดเสียง
              </button>
            )}
            {canReview && (
              <Link href="/home/first-aid" onClick={silence}>
                วิธีช่วยเหลือ
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                silence()
                setViewing(a)
              }}
            >
              {canReview ? 'ยืนยันผล' : 'ดูรายละเอียด'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => dismiss(a.id)}
            className="hub-alert-x"
            aria-label="ปิดการแจ้งเตือนนี้"
          >
            <X className="size-[18px]" />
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
