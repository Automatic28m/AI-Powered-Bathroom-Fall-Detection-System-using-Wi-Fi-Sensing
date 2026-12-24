// Marks a fall that was seeded or simulated, so nobody takes it for a real one
import { isTestFall, TEST_FALL_LABEL } from '@/lib/fall-display'

/** @param {{ event: { modelVersion: string }, className?: string }} props */
export default function TestFallBadge({ event, className = '' }) {
  if (!isTestFall(event)) return null
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-lg bg-subtle px-2 text-xs font-normal leading-5 text-ink-subtle ${className}`}
    >
      {TEST_FALL_LABEL}
    </span>
  )
}
