'use client'

// Dashboard charts (WA-16, Wireframes.md §2): falls per day, and bathrooms per
// calibration status (WA-11). Recharts; colors are the theme's CSS variables
// (app/globals.css), so they follow light/dark mode. The bars grow from the floor each
// time the period changes (the chart is re-mounted with key={days}).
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

const TOOLTIP_STYLE = {
  borderRadius: 14,
  border: '1px solid rgb(var(--c-line))',
  background: 'rgb(var(--c-surface))',
  color: 'rgb(var(--c-ink))',
  fontSize: 12,
  boxShadow: '0 12px 28px -12px rgb(30 28 70 / 0.3)',
}

const TICK = { fill: 'rgb(var(--c-ink-subtle))', fontSize: 12 }

/** @param {{ series: { day: string, count: number }[] }} props */
export function FallsPerDayChart({ series }) {
  const gradient = useId().replace(/:/g, '')
  const data = series.map((d) => ({ ...d, label: formatDayShort(d.day) }))
  const short = data.length <= 14
  return (
    <div className="h-64">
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
            interval={short ? 0 : 'preserveStartEnd'}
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
