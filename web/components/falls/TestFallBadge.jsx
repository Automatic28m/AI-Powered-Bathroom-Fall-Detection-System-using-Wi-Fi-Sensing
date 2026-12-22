// Marks a fall that was seeded or simulated, so nobody takes it for a real one
import { isTestFall, TEST_FALL_LABEL } from '@/lib/fall-display'

/** @param {{ event: { modelVersion: string }, className?: string }} props */
export default function TestFallBadge({ event, className = '' }) {
  if (!isTestFall(event)) return null
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full bg-info/15 px-2 py-0.5 text-[10px] font-semibold text-info ${className}`}
    >
      {TEST_FALL_LABEL}
    </span>
  )
}
