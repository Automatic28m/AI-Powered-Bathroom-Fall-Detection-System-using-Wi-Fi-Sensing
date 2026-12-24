'use client'

// Heatmap modal (Wireframes.md §9): the DAPD heatmap PNG of one fall, its details, and
// the family's answer (real fall or false alarm).
// The image comes from GET /api/fall-events/:id/heatmap, which checks access.
// Click the image (or the expand button) for a full-screen view with zoom.
import { useEffect, useState } from 'react'
import { Download, ExternalLink, ImageOff, Maximize2, Minus, Plus, X } from 'lucide-react'
import FallReview from '@/components/falls/FallReview'
import Modal from '@/components/Modal'
import Portal from '@/components/Portal'
import {
  formatConfidence,
  formatTime,
  heatmapUrl,
  isTestFall,
  TEST_FALL_LABEL,
} from '@/lib/fall-display'
import { formatDate, formatDateTime } from '@/lib/format'

const ZOOMS = [1, 1.5, 2, 3]

/**
 * @param {{ event: import('@/lib/fall-events').FallEventItem | null, onClose: () => void }} props
 */
export default function HeatmapModal({ event, onClose }) {
  return (
    <Modal
      open={Boolean(event)}
      title={event ? `${event.bathroom.name} ${formatDateTime(event.detectedAt)}` : ''}
      onClose={onClose}
      maxWidth="max-w-[45rem]"
    >
      {/* key: a new event starts with a fresh image state */}
      {event && <HeatmapBody key={event.id} event={event} />}
    </Modal>
  )
}

/** @param {{ event: import('@/lib/fall-events').FallEventItem }} props */
function HeatmapBody({ event }) {
  const [failed, setFailed] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const url = heatmapUrl(event.id)
  const alt = `DAPD Heatmap ของเหตุการณ์ล้ม ${event.bathroom.name}`
  const result = event.result ?? {}
  const rows = [
    ['บ้าน', event.bathroom.house.name],
    ['ห้องน้ำ', event.bathroom.name],
    ['วันเวลา', `${formatDate(event.detectedAt)} ${formatTime(event.detectedAt)}`],
    ['ความเชื่อมั่น AI', formatConfidence(event.confidence)],
    ['ผลการจำแนก', result.label === 'fall' ? 'ล้ม (fall)' : (result.label ?? '—')],
    ['รุ่นโมเดล', event.modelVersion],
    ...(isTestFall(event) ? [['ชนิดข้อมูล', `${TEST_FALL_LABEL} (ไม่ใช่การล้มจริง)`]] : []),
    ...(typeof result.inference_ms === 'number'
      ? [['เวลาประมวลผล', `${result.inference_ms} ms`]]
      : []),
  ]

  return (
    <div className="space-y-4">
      <div className="hub-heat">
        {failed ? (
          <div className="flex flex-col items-center gap-2 text-ink-subtle">
            <ImageOff className="size-8" />
            ไม่พบไฟล์ภาพ Heatmap
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="size-full cursor-zoom-in"
              aria-label="ดูภาพเต็มจอ"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- private image from an auth-checked API */}
              <img
                src={url}
                alt={alt}
                className="size-full object-contain"
                onError={() => setFailed(true)}
              />
            </button>
            <div className="absolute right-2 top-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                className="icon-btn !size-10"
                aria-label="เต็มจอ"
                title="เต็มจอ"
              >
                <Maximize2 className="size-4" />
              </button>
              <a
                href={url}
                target="_blank"
                rel="noopener"
                className="icon-btn !size-10"
                aria-label="เปิดแท็บใหม่"
                title="เปิดแท็บใหม่"
              >
                <ExternalLink className="size-4" />
              </a>
              <a
                href={url}
                download={`heatmap-${event.id}.png`}
                className="icon-btn !size-10"
                aria-label="ดาวน์โหลด"
                title="ดาวน์โหลด"
              >
                <Download className="size-4" />
              </a>
            </div>
          </>
        )}
      </div>

      <dl className="hub-facts">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <FallReview event={event} />

      {fullscreen && <FullscreenImage src={url} alt={alt} onClose={() => setFullscreen(false)} />}
    </div>
  )
}

/** Full-screen viewer. Escape closes this view only, not the modal behind it. */
function FullscreenImage({ src, alt, onClose }) {
  const [zoom, setZoom] = useState(0)

  useEffect(() => {
    /** @param {KeyboardEvent} e */
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(z + 1, ZOOMS.length - 1))
      } else if (e.key === '-') {
        setZoom((z) => Math.max(z - 1, 0))
      }
    }
    // Capture on window, so it runs before the modal's own Escape handler
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const scale = ZOOMS[zoom]
  return (
    <Portal>
      <div
        className="fixed inset-0 z-[80] flex animate-fade-in flex-col bg-black/90"
        role="dialog"
        aria-modal="true"
        aria-label="ภาพ Heatmap เต็มจอ"
      >
        <div className="flex items-center justify-end gap-2 p-3 text-white">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(z - 1, 0))}
            disabled={zoom === 0}
            className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-40"
            aria-label="ซูมออก"
          >
            <Minus className="size-5" />
          </button>
          <span className="w-12 text-center text-sm tabular-nums">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(z + 1, ZOOMS.length - 1))}
            disabled={zoom === ZOOMS.length - 1}
            className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-40"
            aria-label="ซูมเข้า"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-2 rounded-lg p-2 hover:bg-white/10"
            aria-label="ปิดภาพเต็มจอ"
          >
            <X className="size-6" />
          </button>
        </div>
        <div
          className="flex-1 overflow-auto"
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <div className="flex min-h-full min-w-full items-center justify-center p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- private image from an auth-checked API */}
            <img
              src={src}
              alt={alt}
              onClick={() => setZoom((z) => (z + 1) % ZOOMS.length)}
              className="max-w-none cursor-zoom-in select-none"
              style={{
                height: `calc((100vh - 6rem) * ${scale})`,
                cursor: zoom === ZOOMS.length - 1 ? 'zoom-out' : 'zoom-in',
              }}
              draggable={false}
            />
          </div>
        </div>
      </div>
    </Portal>
  )
}
