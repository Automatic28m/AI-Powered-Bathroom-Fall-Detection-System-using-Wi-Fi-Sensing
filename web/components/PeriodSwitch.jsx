'use client'

// Segmented control for the chart period (7 / 14 / 30 days) or any other short choice
// (pass format for the button text). The white pill slides to the chosen button.

/**
 * @param {{
 *   value: T,
 *   options: readonly T[],
 *   onChange: (value: T) => void,
 *   label?: string,
 *   format?: (value: T) => string,
 * }} props
 * @template {number | string} T
 */
export default function PeriodSwitch({
  value,
  options,
  onChange,
  label = 'ช่วงเวลาของกราฟ',
  format = (d) => `${d} วัน`,
}) {
  const index = Math.max(0, options.indexOf(value))
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative inline-grid rounded-full bg-subtle p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 rounded-full bg-surface shadow-card transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((d) => (
        <button
          key={d}
          type="button"
          role="radio"
          aria-checked={d === value}
          onClick={() => onChange(d)}
          className={`relative z-10 whitespace-nowrap px-3.5 py-1.5 text-sm font-semibold transition-colors sm:px-4 ${
            d === value ? 'text-ink' : 'text-ink-subtle hover:text-ink'
          }`}
        >
          {format(d)}
        </button>
      ))}
    </div>
  )
}
