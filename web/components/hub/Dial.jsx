'use client'

// Round gauge with tick marks: a big number in the middle and an arc that draws itself
import { useId } from 'react'
import { useCountUp } from '@/lib/use-count-up'

const TICKS = 61
const START = -210
const SWEEP = 240

/** @param {number} r @param {number} part  0 to 1 along the arc */
function point(r, part) {
  const a = ((START + SWEEP * part) * Math.PI) / 180
  return `${(110 + r * Math.cos(a)).toFixed(1)} ${(108 + r * Math.sin(a)).toFixed(1)}`
}

/**
 * @param {{
 *   value: number | null | undefined,
 *   unit?: string,
 *   note: string,
 *   part: number,
 *   late?: boolean,
 * }} props  value: null = no number (a dash), undefined = loading; part: 0 to 1; late: orange to red
 */
export default function Dial({ value, unit = '', note, part, late = false }) {
  const id = useId().replace(/:/g, '')
  const shown = useCountUp(value ?? undefined)
  const k = Math.max(0, Math.min(1, part))
  const on = Math.round(k * (TICKS - 1))
  return (
    <div
      className={`hub-dial ${late ? 'hub-dial-late' : ''}`}
      role="img"
      aria-label={value == null ? note : `${value} ${unit} ${note}`}
    >
      <svg viewBox="0 0 220 168" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="var(--g1)" />
            <stop offset=".45" stopColor="var(--g2)" />
            <stop offset="1" stopColor="var(--g3)" />
          </linearGradient>
        </defs>
        {Array.from({ length: TICKS }, (_, i) => (
          <path
            key={i}
            className={k > 0 && i <= on ? 'hub-tick hub-tick-on' : 'hub-tick'}
            style={{ transitionDelay: `${i * 12}ms` }}
            d={`M${point(85, i / (TICKS - 1))}L${point(i % 5 ? 79 : 75, i / (TICKS - 1))}`}
          />
        ))}
        {k > 0 && (
          <path
            className="hub-arc"
            pathLength="1"
            style={{ strokeDashoffset: 1 - k }}
            stroke={`url(#${id})`}
            d={`M${point(91, 0)}A91 91 0 1 1 ${point(91, 1)}`}
          />
        )}
      </svg>
      <div className="hub-dial-text">
        <p>
          <b>{value == null ? '–' : shown}</b>
          {value != null && unit}
        </p>
        <span>{note}</span>
      </div>
    </div>
  )
}
