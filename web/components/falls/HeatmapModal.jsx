'use client'

// Heatmap modal (Wireframes.md §9): the DAPD heatmap PNG of one fall + its details.
// The image comes from GET /api/fall-events/:id/heatmap, which checks access.
import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import Modal from '@/components/Modal'
import { formatConfidence, heatmapUrl } from '@/lib/fall-display'
import { formatDateTime } from '@/lib/format'

/**
 * @param {{ event: import('@/lib/fall-events').FallEventItem | null, onClose: () => void }} props
 */
export default function HeatmapModal({ event, onClose }) {
  return (
    <Modal open={Boolean(event)} title="ภาพ DAPD Heatmap" onClose={onClose} maxWidth="max-w-2xl">
      {/* key: a new event starts with a fresh image state */}
      {event && <HeatmapBody key={event.id} event={event} />}
    </Modal>
  )
}

/** @param {{ event: import('@/lib/fall-events').FallEventItem }} props */
function HeatmapBody({ event }) {
  const [failed, setFailed] = useState(false)
  const result = event.result ?? {}
  const rows = [
    ['บ้าน', event.bathroom.house.name],
    ['ห้องน้ำ', event.bathroom.name],
    ['วันเวลา', formatDateTime(event.detectedAt)],
    ['ความเชื่อมั่น AI', formatConfidence(event.confidence)],
    ['ผลการจำแนก', result.label === 'fall' ? 'ล้ม (fall)' : (result.label ?? '—')],
    ['รุ่นโมเดล', event.modelVersion],
    ...(typeof result.inference_ms === 'number'
      ? [['เวลาประมวลผล', `${result.inference_ms} ms`]]
      : []),
  ]

  return (
    <div className="space-y-6">
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[14px] bg-[#f3f2f7]">
        {failed ? (
          <div className="flex flex-col items-center gap-2 text-sm text-[#a3a3a3]">
            <ImageOff className="size-8" />
            ไม่พบไฟล์ภาพ Heatmap
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- private image from an auth-checked API
          <img
            src={heatmapUrl(event.id)}
            alt={`DAPD Heatmap ของเหตุการณ์ล้ม ${event.bathroom.name}`}
            className="size-full object-contain"
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[9rem_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-[#a3a3a3]">{label}</dt>
            <dd className="font-medium text-[#464255]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
