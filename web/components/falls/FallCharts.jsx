'use client'

// Dashboard charts (WA-16, WU-2, Wireframes.md §2): falls per day, the day × time matrix
// of falls, and bathrooms per calibration status (WA-11). Plain HTML and SVG, styled and
// animated in app/hub.css (.hub-bars, .hub-mx, .hub-donut).
import StatusText from '@/components/StatusText'
import { formatDayShort } from '@/lib/fall-display'
import { cellLabel, SLOTS, WEEKDAYS } from '@/lib/fall-matrix'

/** @param {{ day: string, count: number }[]} list */
const sum = (list) => list.reduce((n, d) => n + d.count, 0)

/**
 * "รวม 11 ครั้ง มากกว่าช่วงก่อนหน้า 8 ครั้ง"
 * @param {{ day: string, count: number }[]} series  oldest first
 * @param {number} days
 */
export function trendText(series, days) {
  const total = sum(series.slice(-days))
  if (series.length < days * 2) {
    return `รวม ${total} ครั้ง เฉลี่ย ${(total / days).toFixed(1)} ครั้งต่อวัน`
  }
  const diff = total - sum(series.slice(-days * 2, -days))
  if (diff === 0) return `รวม ${total} ครั้ง เท่ากับช่วงก่อนหน้า`
  return `รวม ${total} ครั้ง ${diff > 0 ? 'มากกว่า' : 'น้อยกว่า'}ช่วงก่อนหน้า ${Math.abs(diff)} ครั้ง`
}

/**
 * Falls per Bangkok day, oldest first (the chart of scope WA-16)
 * @param {{ series: { day: string, count: number }[] }} props
 */
export function FallsPerDayChart({ series }) {
  const max = Math.max(2, ...series.map((d) => d.count))
  const every = series.length <= 7 ? 1 : series.length <= 14 ? 2 : 6
  return (
    <div
      key={series.length}
      className="hub-bars"
      role="img"
      aria-label={`จำนวนการล้มรายวัน ${series.length} วันล่าสุด รวม ${sum(series)} ครั้ง`}
    >
      {series.map(({ day, count }, i) => (
        <div key={day} className="hub-bar" style={{ '--i': i }}>
          <span className="hub-bar-tip">
            {formatDayShort(day)} <b>{count} ครั้ง</b>
          </span>
          <span className="hub-bar-area">
            <i data-zero={count === 0 || undefined} style={{ height: `${(count / max) * 100}%` }}>
              {count > 0 && <b>{count}</b>}
            </i>
          </span>
          <small>{(series.length - 1 - i) % every === 0 ? formatDayShort(day) : ''}</small>
        </div>
      ))}
    </div>
  )
}

const STATUS = /** @type {const} */ ([
  { key: 'ok', label: 'ปรับเทียบแล้ว', tone: 'ok', color: 'rgb(var(--c-primary))' },
  { key: 'due', label: 'ควรปรับเทียบใหม่', tone: 'warn', color: 'rgb(var(--c-warning))' },
  { key: 'never', label: 'ยังไม่ได้ปรับเทียบ', tone: 'off', color: 'rgb(var(--c-line-strong))' },
])
const R = 54
const ROUND = 2 * Math.PI * R

/** @param {{ calibration: { ok: number, due: number, never: number } }} props */
export function CalibrationDonut({ calibration }) {
  const total = calibration.ok + calibration.due + calibration.never
  const parts = STATUS.filter((s) => calibration[s.key] > 0)
  // A gap with one part shows as a seam in a full ring
  const gap = parts.length > 1 ? 3 : 0
  let start = 0
  return (
    <div className="hub-donut">
      <svg
        viewBox="0 0 140 140"
        role="img"
        aria-label={`ปรับเทียบแล้ว ${calibration.ok} จาก ${total} ห้อง`}
      >
        <circle cx="70" cy="70" r={R} className="hub-donut-back" />
        <g className="hub-donut-ring">
          {parts.map((s) => {
            const length = (calibration[s.key] / total) * ROUND
            const offset = -start
            start += length
            return (
              <circle
                key={s.key}
                cx="70"
                cy="70"
                r={R}
                stroke={s.color}
                strokeDasharray={`${Math.max(0, length - gap)} ${ROUND}`}
                strokeDashoffset={offset}
              >
                <title>{`${s.label} ${calibration[s.key]} ห้อง`}</title>
              </circle>
            )
          })}
        </g>
        <text x="70" y="78" textAnchor="middle">
          {calibration.ok}/{total}
        </text>
      </svg>
      <ul>
        {STATUS.map((s) => (
          <li key={s.key}>
            <StatusText tone={s.tone}>{s.label}</StatusText>
            <b>{calibration[s.key]}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Day × time matrix: 7 Bangkok weekdays (Monday first) × 4 parts of the day, from the stats
 * APIs' `matrix`. The cells show the count, redder for more. With onSelect, a cell with
 * falls is a button that lists them.
 * @param {{
 *   matrix: number[][],
 *   onSelect?: (cell: import('@/lib/fall-matrix').MatrixCell) => void,
 *   selected?: import('@/lib/fall-matrix').MatrixCell | null,
 * }} props
 */
export function FallMatrix({ matrix, onSelect, selected = null }) {
  const max = Math.max(1, ...matrix.flat())
  return (
    <table className="hub-mx">
      <caption className="sr-only">จำนวนการล้มแยกตามวันในสัปดาห์และช่วงเวลาของวัน</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">วัน</span>
          </th>
          {SLOTS.map((s) => (
            <th key={s.name} scope="col">
              <b>{s.name}</b>
              {s.hours}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {matrix.map((row, d) => (
          <tr key={WEEKDAYS[d].short}>
            <th scope="row" aria-label={WEEKDAYS[d].long}>
              {WEEKDAYS[d].short}
            </th>
            {row.map((count, s) => {
              const cell = { weekday: d + 1, slot: s }
              const label = `${cellLabel(cell)} ${count} ครั้ง`
              const style = {
                '--i': d + s,
                ...(count > 0 && { '--heat': `${22 + (count / max) * 50}%` }),
              }
              return (
                <td key={s}>
                  {onSelect && count > 0 ? (
                    <button
                      type="button"
                      className="hub-mx-cell"
                      title={`${label} กดเพื่อดูรายการ`}
                      aria-label={`${label} ดูรายการ`}
                      aria-pressed={selected?.weekday === d + 1 && selected?.slot === s}
                      onClick={() => onSelect(cell)}
                      style={style}
                    >
                      {count}
                    </button>
                  ) : (
                    <div className="hub-mx-cell" title={label} style={style}>
                      {count > 0 ? count : <span className="sr-only">0</span>}
                    </div>
                  )}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
