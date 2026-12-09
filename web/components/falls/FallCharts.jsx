'use client'

// Dashboard charts (WA-16, Wireframes.md §2): falls per day, and bathrooms per
// calibration status (WA-11). Recharts, colors are the theme's CSS variables (app/globals.css), so they follow light/dark mode.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatDayShort } from '@/lib/fall-display'

const TOOLTIP_STYLE = {
  borderRadius: 14,
  border: '1px solid rgb(var(--c-line))',
  background: 'rgb(var(--c-surface))',
  color: 'rgb(var(--c-ink))',
  fontSize: 12,
  boxShadow: '0 4px 8px 0 rgb(0 0 0 / 0.04)',
}

/** @param {{ series: { day: string, count: number }[] }} props */
export function FallsPerDayChart({ series }) {
  const data = series.map((d) => ({ ...d, label: formatDayShort(d.day) }))
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(var(--c-line))" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'rgb(var(--c-ink-subtle))', fontSize: 12 }}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'rgb(var(--c-ink-subtle))', fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: 'rgb(var(--c-primary) / 0.08)' }}
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => [`${value} ครั้ง`, 'การล้ม']}
          />
          <Bar dataKey="count" fill="rgb(var(--c-primary))" radius={[6, 6, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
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

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center xl:flex-col 2xl:flex-row">
      <div className="relative size-48 shrink-0">
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.filter((d) => d.value > 0)}
                dataKey="value"
                nameKey="label"
                innerRadius="68%"
                outerRadius="100%"
                // A gap with one slice shows as a seam in a full ring
                paddingAngle={data.filter((d) => d.value > 0).length > 1 ? 2 : 0}
                stroke="none"
              >
                {data
                  .filter((d) => d.value > 0)
                  .map((d) => (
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
          <span className="text-3xl font-bold text-ink-muted">{total}</span>
          <span className="text-xs text-ink-subtle">ห้องน้ำ</span>
        </div>
      </div>
      <ul className="space-y-3 text-sm">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-3">
            <span className="size-3 rounded-full" style={{ background: d.color }} />
            <span className="text-ink-muted">{d.label}</span>
            <span className="ml-auto pl-4 font-semibold text-ink-muted">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
