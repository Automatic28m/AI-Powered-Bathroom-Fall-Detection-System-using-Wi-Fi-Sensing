// Calibration status badge (WA-11)
import { formatDate } from '@/lib/format'

const STYLES = {
  ok: { label: 'ปกติ', className: 'bg-primary/15 text-primary-strong' },
  due: { label: 'ควรปรับเทียบใหม่', className: 'bg-warning/20 text-warning-strong' },
  never: { label: 'ยังไม่ได้ปรับเทียบ', className: 'bg-line-strong/40 text-secondary' },
}

/**
 * @param {{ calibration: import('@/lib/bathrooms').Calibration, showDue?: boolean }} props
 */
export default function CalibrationBadge({ calibration, showDue = false }) {
  const style = STYLES[calibration.status]
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span
        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${style.className}`}
      >
        {calibration.status === 'due' && <span aria-hidden="true">⚠️&nbsp;</span>}
        {style.label}
      </span>
      {showDue && calibration.dueAt && (
        <span className="text-xs text-ink-subtle">
          {calibration.status === 'due' ? 'ครบกำหนดเมื่อ' : 'ครบกำหนด'}{' '}
          {formatDate(calibration.dueAt)}
        </span>
      )}
    </span>
  )
}
