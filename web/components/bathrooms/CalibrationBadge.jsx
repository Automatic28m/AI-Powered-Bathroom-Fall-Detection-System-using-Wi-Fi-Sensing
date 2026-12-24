// Calibration status (WA-11)
import StatusText from '@/components/StatusText'
import { formatDate } from '@/lib/format'

const STATES = /** @type {const} */ ({
  ok: { label: 'ปกติ', tone: 'ok' },
  due: { label: 'ควรปรับเทียบใหม่', tone: 'warn' },
  never: { label: 'ยังไม่ได้ปรับเทียบ', tone: 'off' },
})

/**
 * @param {{ calibration: import('@/lib/bathrooms').Calibration, showDue?: boolean }} props
 */
export default function CalibrationBadge({ calibration, showDue = false }) {
  const { label, tone } = STATES[calibration.status]
  return (
    <span className="inline-flex flex-col items-start">
      <StatusText tone={tone}>{label}</StatusText>
      {showDue && calibration.dueAt && (
        <span className="whitespace-nowrap text-[13px] text-ink-subtle">
          {calibration.status === 'due' ? 'ครบกำหนดเมื่อ' : 'ครบกำหนด'}{' '}
          {formatDate(calibration.dueAt)}
        </span>
      )}
    </span>
  )
}
