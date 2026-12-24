// State of a bathroom on the dashboards: a fall today comes first, then the calibration.
// It does NOT say whether the sensor is online.

const RECENT_MS = 10 * 60 * 1000

/** status: the color of StatusText; icon: classes of the room's icon in the table */
export const TONES = /** @type {const} */ ({
  recent: { label: 'เพิ่งพบการล้ม', status: 'bad', icon: 'bg-danger/15 text-danger-strong' },
  today: { label: 'มีการล้มวันนี้', status: 'bad', icon: 'bg-danger/15 text-danger-strong' },
  due: { label: 'ควรปรับเทียบใหม่', status: 'warn', icon: 'bg-subtle text-warning-strong' },
  never: { label: 'ยังไม่ได้ปรับเทียบ', status: 'off', icon: 'bg-subtle text-ink-subtle' },
  calm: { label: 'ปกติ', status: 'ok', icon: 'bg-subtle text-accent-strong' },
})

/** Bangkok day "YYYY-MM-DD" @param {Date} d */
export const bangkokDay = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d)

/**
 * @param {{
 *   lastFallAt: string | null,
 *   calibration?: import('@/lib/bathrooms').Calibration,
 * }} room  calibration: only admins see it
 * @param {Date} now
 * @returns {keyof typeof TONES}
 */
export function toneOf({ lastFallAt, calibration }, now) {
  if (lastFallAt) {
    const at = new Date(lastFallAt)
    if (now.getTime() - at.getTime() < RECENT_MS) return 'recent'
    if (bangkokDay(at) === bangkokDay(now)) return 'today'
  }
  if (calibration && calibration.status !== 'ok') return calibration.status
  return 'calm'
}

/**
 * Whole Bangkok days from one time to another: yesterday evening to this morning is 1.
 * @param {string | Date} from
 * @param {Date} to
 */
export function daysBetween(from, to) {
  const day = (/** @type {Date} */ d) => Date.parse(`${bangkokDay(d)}T00:00:00Z`)
  return Math.round((day(to) - day(new Date(from))) / 86_400_000)
}

/**
 * Bathrooms with the newest fall first, the rest in the order they came
 * @template {{ lastFallAt: string | null }} T
 * @param {T[]} rooms
 */
export const newestFallFirst = (rooms) =>
  rooms.slice().sort((a, b) => (b.lastFallAt ?? '').localeCompare(a.lastFallAt ?? ''))
