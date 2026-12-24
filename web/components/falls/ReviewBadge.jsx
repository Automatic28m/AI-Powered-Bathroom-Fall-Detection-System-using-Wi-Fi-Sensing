// What the family answered about a detected fall: real, false alarm, or nothing yet
import StatusText from '@/components/StatusText'

const STATES = /** @type {const} */ ({
  real: { label: 'ล้มจริง', tone: 'bad' },
  false_alarm: { label: 'แจ้งเตือนผิด', tone: 'off' },
  none: { label: 'รอยืนยัน', tone: 'warn' },
})

/** @param {{ review?: import('@/lib/fall-events').FallReviewItem | null }} props */
export default function ReviewBadge({ review }) {
  const { label, tone } = STATES[review?.verdict ?? 'none']
  return <StatusText tone={tone}>{label}</StatusText>
}
