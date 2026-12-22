'use client'

// Dashboard charts (WA-16, WU-2, Wireframes.md §2): falls per day, the day × time
// matrix of falls, and bathrooms per calibration status (WA-11, Recharts). Colors are the theme's CSS
// variables (app/globals.css), so they follow light/dark mode.
import { useId } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDayShort } from '@/lib/fall-display'
import { cellLabel, SLOTS, WEEKDAYS } from '@/lib/fall-matrix'

const TOOLTIP_STYLE = {
  borderRadius: 14,
  border: '1px solid rgb(var(--c-line))',
  background: 'rgb(var(--c-surface))',
  color: 'rgb(var(--c-ink))',
  fontSize: 12,
  boxShadow: '0 12px 28px -12px rgb(30 28 70 / 0.3)',
}

const TICK = { fill: 'rgb(var(--c-ink-subtle))', fontSize: 12 }

/**
 * Falls per Bangkok day, oldest first (the chart of scope WA-16). One sentence first,
 * like FallMatrix: the total, the daily average and the worst day.
 * @param {{ series: { day: string, count: number }[] }} props
 */
export function FallsPerDayChart({ series }) {
  const gradient = useId().replace(/:/g, '')
  const data = series.map((d) => ({ ...d, label: formatDayShort(d.day) }))
  const short = data.length <= 14
  const total = series.reduce((sum, d) => sum + d.count, 0)
  const worst = series.reduce((top, d) => (d.count > top.count ? d : top), series[0])
  const average = series.length ? total / series.length : 0
  return (
    <div>
      <p className="mb-4 text-sm text-ink-muted">
        {total === 0 ? (
          'ไม่พบการล้มในช่วงนี้'
        ) : (
          <>
            เฉลี่ย <span className="font-semibold text-ink">{average.toFixed(1)}</span> ครั้งต่อวัน ·
            มากที่สุด
            <span className="font-semibold text-danger-strong">
              {formatDayShort(worst.day)}
            </span>{' '}
            {worst.count} ครั้ง
          </>
        )}
      </p>
      <div className="h-[22rem]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            key={data.length}
            data={data}
            margin={{ top: 22, right: 4, left: -18, bottom: 0 }}
            barCategoryGap={short ? '28%' : '18%'}
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="rgb(var(--c-danger))" stopOpacity={0.55} />
                <stop offset="1" stopColor="rgb(var(--c-danger))" stopOpacity={1} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="rgb(var(--c-line))" strokeDasharray="4 6" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={TICK}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={TICK} />
            <Tooltip
              cursor={{ fill: 'rgb(var(--c-accent) / 0.08)', radius: 10 }}
              contentStyle={TOOLTIP_STYLE}
              formatter={(value) => [`${value} ครั้ง`, 'การล้ม']}
            />
            <Bar
              dataKey="count"
              fill={`url(#${gradient})`}
              radius={[8, 8, 3, 3]}
              maxBarSize={44}
              minPointSize={3}
              animationDuration={800}
              animationEasing="ease-out"
            >
              {/* A day with no falls shows as a short grey stub, not a red one */}
              {data.map((d) => (
                <Cell
                  key={d.day}
                  fill={d.count > 0 ? `url(#${gradient})` : 'rgb(var(--c-line-strong))'}
                />
              ))}
              {short && (
                <LabelList
                  dataKey="count"
                  position="top"
                  offset={8}
                  style={{ fill: 'rgb(var(--c-ink-muted))', fontSize: 12, fontWeight: 600 }}
                />
              )}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

const STATUS = [
  { key: 'ok', label: 'ปกติ', color: 'rgb(var(--c-primary))' },
  { key: 'due', label: 'ควรปรับเทียบใหม่', color: 'rgb(var(--c-warning))' },
  { key: 'never', label: 'ยังไม่ได้ปรับเทียบ', color: 'rgb(var(--c-secondary))' },
]

/** @param {{ calibration: { ok: number, due: number, never: number } }} props */
export function CalibrationDonut({ calibration }) {
  const data = STATUS.map((s) => ({ ...s, value: calibration[/** @type {'ok'} */ (s.key)] }))
  const total = data.reduce((sum, d) => sum + d.value, 0)
  const slices = data.filter((d) => d.value > 0)

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center xl:flex-col 2xl:flex-row">
      <div className="relative size-44 shrink-0">
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="label"
                innerRadius="70%"
                outerRadius="100%"
                startAngle={90}
                endAngle={-270}
                // A gap with one slice shows as a seam in a full ring
                paddingAngle={slices.length > 1 ? 3 : 0}
                cornerRadius={slices.length > 1 ? 6 : 0}
                stroke="none"
                animationDuration={900}
              >
                {slices.map((d) => (
                  <Cell key={d.key} fill={d.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value, name) => [`${value} ห้อง`, name]}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="size-full rounded-full border-[16px] border-subtle" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-brand text-3xl font-bold text-ink">
            {calibration.ok}
            <span className="text-lg text-ink-subtle">/{total}</span>
          </span>
          <span className="text-xs text-ink-subtle">ปกติ</span>
        </div>
      </div>
      <ul className="w-full max-w-[15rem] space-y-2.5 text-sm">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-3 rounded-xl bg-subtle/60 px-3 py-2">
            <span className="size-3 rounded-full" style={{ background: d.color }} />
            <span className="text-ink-muted">{d.label}</span>
            <span className="ml-auto pl-4 font-semibold text-ink">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Day × time matrix: 7 Bangkok weekdays (Monday first) × 4 parts of the day, from the
// stats APIs' `matrix`. One sentence says when falls happen most; the cells show the
// count, redder for more. Cells with no falls stay empty, so the eye goes to the falls.
// With onSelect, a cell with falls is a button that lists them.
const LEVELS = [
  { background: 'rgb(var(--c-subtle))' },
  { background: 'rgb(var(--c-danger) / 0.2)', color: 'rgb(var(--c-ink))' },
  { background: 'rgb(var(--c-danger) / 0.45)', color: 'rgb(var(--c-ink))' },
  { background: 'rgb(var(--c-danger))', color: 'rgb(var(--c-on-danger))' },
]
// With fewer falls than this, "most often" would be a guess
const MIN_FOR_PATTERN = 3

/**
 * @param {{
 *   matrix: number[][],
 *   onSelect?: (cell: import('@/lib/fall-matrix').MatrixCell) => void,
 *   selected?: import('@/lib/fall-matrix').MatrixCell | null,
 * }} props
 */
export function FallMatrix({ matrix, onSelect, selected = null }) {
  const max = Math.max(0, ...matrix.flat())
  const slotTotals = SLOTS.map((_, s) => matrix.reduce((sum, row) => sum + row[s], 0))
  const total = slotTotals.reduce((sum, n) => sum + n, 0)
  const peak = slotTotals.indexOf(Math.max(...slotTotals))

  return (
    <div>
      <p className="mb-4 text-sm text-ink-muted">
        {total === 0 ? (
          'ไม่พบการล้มในช่วงนี้'
        ) : total < MIN_FOR_PATTERN ? (
          <>พบการล้ม {total} ครั้ง ยังน้อยเกินไปที่จะบอกช่วงเวลาที่พบบ่อย</>
        ) : (
          <>
            พบบ่อยที่สุดช่วง
            <span className="font-semibold text-danger-strong">{SLOTS[peak].name}</span> (
            {SLOTS[peak].hours}) {slotTotals[peak]} จาก {total} ครั้ง
          </>
        )}
      </p>
      <table className="w-full table-fixed border-separate border-spacing-1 text-center sm:border-spacing-1.5">
        <caption className="sr-only">จำนวนการล้มแยกตามวันในสัปดาห์และช่วงเวลาของวัน</caption>
        <thead>
          <tr>
            <th scope="col" className="w-9 sm:w-24">
              <span className="sr-only">วัน</span>
            </th>
            {SLOTS.map((s) => (
              <th key={s.name} scope="col" className="pb-1 font-normal">
                <span className="block text-xs font-semibold text-ink sm:text-sm">{s.name}</span>
                <span className="block whitespace-nowrap text-[11px] text-ink-subtle sm:text-xs">
                  {s.hours}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, d) => (
            <tr key={WEEKDAYS[d].short}>
              <th scope="row" className="text-left text-sm font-medium text-ink-muted">
                <span className="sm:hidden" aria-hidden="true">
                  {WEEKDAYS[d].short}
                </span>
                <span className="sr-only sm:not-sr-only">{WEEKDAYS[d].long.replace('วัน', '')}</span>
              </th>
              {row.map((count, s) => {
                const cell = { weekday: d + 1, slot: s }
                const label = `${cellLabel(cell)} ${count} ครั้ง`
                const style = LEVELS[count === 0 ? 0 : Math.ceil((count / max) * 3)]
                const isSelected = selected?.weekday === d + 1 && selected?.slot === s
                const shape = 'h-11 w-full rounded-xl text-base font-semibold tabular-nums'
                return (
                  <td key={s} className="p-0">
                    {onSelect && count > 0 ? (
                      <button
                        type="button"
                        title="ดูรายการ"
                        aria-label={`${label} ดูรายการ`}
                        aria-pressed={isSelected}
                        onClick={() => onSelect(cell)}
                        className={`${shape} transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                          isSelected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                        }`}
                        style={style}
                      >
                        {count}
                      </button>
                    ) : (
                      <div className={`${shape} grid place-items-center`} style={style}>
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
    </div>
  )
}
