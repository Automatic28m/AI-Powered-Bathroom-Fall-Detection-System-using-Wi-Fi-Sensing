// Display helpers for fall events (WA-16, WU-2). Safe to import in the browser.

/**
 * AI confidence 0–1 as a whole percent, e.g. 0.912 → "91%".
 * @param {number} confidence
 */
export function formatConfidence(confidence) {
  return `${Math.round(confidence * 100)}%`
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
