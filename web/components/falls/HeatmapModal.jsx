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
import { formatConfidence, heatmapUrl, isTestFall, TEST_FALL_LABEL } from '@/lib/fall-display'
import { formatDateTime } from '@/lib/format'

const ZOOMS = [1, 1.5, 2, 3]

/**
 * @param {{ event: import('@/lib/fall-events').FallEventItem | null, onClose: () => void }} props
 */
export default function HeatmapModal({ event, onClose }) {
  return (
    <Modal open={Boolean(event)} title="รายละเอียดการล้ม" onClose={onClose} maxWidth="max-w-4xl">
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
    ['วันเวลา', formatDateTime(event.detectedAt)],
    ['ผลการจำแนก', result.label === 'fall' ? 'ล้ม (fall)' : (result.label ?? '—')],
    ['รุ่นโมเดล', event.modelVersion],
    ...(isTestFall(event) ? [['ชนิดข้อมูล', `${TEST_FALL_LABEL} (ไม่ใช่การล้มจริง)`]] : []),
    ...(typeof result.inference_ms === 'number'
      ? [['เวลาประมวลผล', `${result.inference_ms} ms`]]
      : []),
  ]

  return (
    <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
      <div className="space-y-3">
        <div className="group relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-subtle">
          {failed ? (
            <div className="flex flex-col items-center gap-2 text-sm text-ink-subtle">
              <ImageOff className="size-8" />
              ไม่พบไฟล์ภาพ Heatmap
            </div>
          ) : (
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
              <span className="absolute right-2 top-2 rounded-lg bg-black/50 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize2 className="size-4" />
              </span>
            </button>
          )}
        </div>
        {!failed && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              className="sedap-btn-outline h-9 px-3"
            >
              <Maximize2 className="size-4" /> เต็มจอ
            </button>
            <a href={url} target="_blank" rel="noopener" className="sedap-btn-outline h-9 px-3">
              <ExternalLink className="size-4" /> เปิดแท็บใหม่
            </a>
            <a
              href={url}
              download={`heatmap-${event.id}.png`}
              className="sedap-btn-outline h-9 px-3"
            >
              <Download className="size-4" /> ดาวน์โหลด
            </a>
          </div>
        )}
      </div>

      {/* The question comes first on a phone, before the picture */}
      <div className="order-first space-y-5 md:order-none">
        <FallReview event={event} />
        <ConfidenceMeter confidence={event.confidence} />
        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-ink-subtle">{label}</dt>
              <dd className="break-words font-medium text-ink-muted">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {fullscreen && <FullscreenImage src={url} alt={alt} onClose={() => setFullscreen(false)} />}
    </div>
  )
}

/** @param {{ confidence: number }} props */
function ConfidenceMeter({ confidence }) {
  const pct = Math.max(0, Math.min(100, Math.round(confidence * 100)))
  const tone = pct >= 80 ? 'bg-danger' : pct >= 50 ? 'bg-warning' : 'bg-info'
  return (
    <div className="rounded-xl bg-subtle p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-ink-subtle">ความเชื่อมั่น AI</span>
        <span className="text-2xl font-bold text-ink">{formatConfidence(confidence)}</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-line"
        role="meter"
        aria-label="ความเชื่อมั่น AI"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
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
