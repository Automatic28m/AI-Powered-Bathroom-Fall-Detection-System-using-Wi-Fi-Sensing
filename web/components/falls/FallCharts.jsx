'use client'

// Dashboard charts (WA-16, Wireframes.md §2): falls per day, and bathrooms per
// calibration status (WA-11). Recharts, colors from DesignSystem.md §2.3.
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
  border: '1px solid #ebebeb',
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
          <CartesianGrid vertical={false} stroke="#ebebeb" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#a3a3a3', fontSize: 12 }}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#a3a3a3', fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(45, 156, 219, 0.08)' }}
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => [`${value} ครั้ง`, 'การล้ม']}
          />
          <Bar dataKey="count" fill="#2d9cdb" radius={[6, 6, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

const STATUS = [
  { key: 'ok', label: 'ปกติ', color: '#00b074' },
  { key: 'due', label: 'ควรปรับเทียบใหม่', color: '#f7c604' },
  { key: 'never', label: 'ยังไม่ได้ปรับเทียบ', color: '#5e6c93' },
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
                paddingAngle={2}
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
          <div className="size-full rounded-full border-[16px] border-[#f3f2f7]" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold text-[#464255]">{total}</span>
          <span className="text-xs text-[#a3a3a3]">ห้องน้ำ</span>
        </div>
      </div>
      <ul className="space-y-3 text-sm">
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-3">
            <span className="size-3 rounded-full" style={{ background: d.color }} />
            <span className="text-[#464255]">{d.label}</span>
            <span className="ml-auto pl-4 font-semibold text-[#464255]">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
