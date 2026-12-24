// Side card: falls in the period, as a number and a small chart
import AreaSpark from '@/components/hub/AreaSpark'
import SideCard from '@/components/hub/SideCard'
import { useCountUp } from '@/lib/use-count-up'
import { MATRIX_DAYS } from '@/lib/validators/fall-event'

/**
 * @param {{
 *   title: string,
 *   series: { day: string, count: number }[] | undefined,
 *   days: number,
 *   onDays: (days: number) => void,
 * }} props  series: falls per day, oldest first, `days` long or longer
 */
export default function FallsSpark({ title, series, days, onDays }) {
  const counts = series?.map((d) => d.count)
  const now = counts?.slice(-days) ?? []
  const total = sum(now)
  const shown = useCountUp(series && total)
  // The days before, when the series goes back far enough
  const before = counts && counts.length >= days * 2 ? sum(counts.slice(-days * 2, -days)) : null
  const diff = before === null ? 0 : total - before

  // 30 days are drawn as 3-day sums, or the line is only noise
  const size = days > 14 ? 3 : 1
  const values = Array.from({ length: Math.ceil(days / size) }, (_, i) =>
    sum(now.slice(i * size, (i + 1) * size))
  )
  const max = Math.max(2, ...values)

  return (
    <SideCard
      title={title}
      right={
        <select
          value={days}
          onChange={(e) => onDays(Number(e.target.value))}
          className="hub-select"
          aria-label="ช่วงเวลาของกราฟการล้ม"
        >
          {MATRIX_DAYS.map((d) => (
            <option key={d} value={d}>
              {d} วัน
            </option>
          ))}
        </select>
      }
    >
      <div className="hub-spark">
        <div>
          <p className="whitespace-nowrap text-sm text-ink-muted">
            <b className="hub-big">{series ? shown : '–'}</b> ครั้ง
          </p>
          <span
            className={`hub-tag ${diff > 0 ? 'hub-tag-warn' : diff < 0 ? 'hub-tag-ok' : ''}`}
            title={before === null ? undefined : `ช่วง ${days} วันก่อนหน้า ${before} ครั้ง`}
          >
            {before === null
              ? `เฉลี่ย ${(total / days).toFixed(1)}/วัน`
              : diff === 0
                ? 'เท่าช่วงก่อน'
                : `${diff > 0 ? '↑ เพิ่มขึ้น' : '↓ ลดลง'} ${Math.abs(diff)} ครั้ง`}
          </span>
        </div>
        {series ? (
          <AreaSpark
            key={days}
            values={values}
            max={max}
            ticks={max % 2 ? [max, 0] : [max, max / 2, 0]}
            label={`การล้มใน ${days} วันล่าสุด รวม ${total} ครั้ง`}
          />
        ) : (
          <div className="h-16 animate-pulse rounded-xl bg-subtle" />
        )}
      </div>
    </SideCard>
  )
}

/** @param {number[]} list */
const sum = (list) => list.reduce((a, b) => a + b, 0)
