// What the family answered about a detected fall: real, false alarm, or nothing yet
import { CheckCircle2, CircleHelp, XCircle } from 'lucide-react'

const STATES = {
  real: { label: 'ล้มจริง', icon: CheckCircle2, className: 'bg-danger/15 text-danger-strong' },
  false_alarm: { label: 'แจ้งเตือนผิด', icon: XCircle, className: 'bg-subtle text-ink-muted' },
  none: { label: 'รอยืนยัน', icon: CircleHelp, className: 'bg-warning/15 text-warning-strong' },
}

/** @param {{ review?: import('@/lib/fall-events').FallReviewItem | null }} props */
export default function ReviewBadge({ review }) {
  const { label, icon: Icon, className } = STATES[review?.verdict ?? 'none']
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${className}`}
    >
      <Icon className="size-3.5" />
      {label}
    </span>
  )
}
