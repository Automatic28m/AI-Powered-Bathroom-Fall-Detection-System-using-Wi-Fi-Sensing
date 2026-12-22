// Display helpers for fall events (WA-16, WU-2). Safe to import in the browser.
import { TEST_MODEL_VERSIONS } from '@/prisma/test-model-versions.mjs'

/**
 * A fall made by the seed script or the demo button, not detected by the model.
 * @param {{ modelVersion: string }} event
 */
export const isTestFall = (event) => TEST_MODEL_VERSIONS.includes(event.modelVersion)

/** Shown next to a fall that is not real */
export const TEST_FALL_LABEL = 'ข้อมูลทดสอบ'

/**
 * AI confidence 0–1 as a whole percent, e.g. 0.912 → "91%".
 * @param {number} confidence
 */
export function formatConfidence(confidence) {
  return `${Math.round(confidence * 100)}%`
}

/**
 * Time only, e.g. "14:32:01 น."
 * @param {string | Date} value
 */
export function formatTime(value) {
  return `${new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value))} น.`
}

/** URL of a fall's heatmap PNG (auth checked by the API) @param {number} id */
export const heatmapUrl = (id) => `/api/fall-events/${id}/heatmap`

/**
 * How long ago, e.g. "5 นาทีที่แล้ว", "เมื่อวาน", "3 วันที่แล้ว".
 * @param {string | Date} value
 * @param {Date} [now]
 */
export function formatAgo(value, now = new Date()) {
  const seconds = Math.round((new Date(value).getTime() - now.getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat('th', { numeric: 'auto' })
  const abs = Math.abs(seconds)
  if (abs < 60) return 'เมื่อสักครู่'
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 30 * 86_400) return rtf.format(Math.round(seconds / 86_400), 'day')
  return rtf.format(Math.round(seconds / (30 * 86_400)), 'month')
}

/**
 * Chart axis label for a Bangkok day "YYYY-MM-DD", e.g. "1 ธ.ค."
 * @param {string} day
 */
export function formatDayShort(day) {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${day}T00:00:00+07:00`))
}
