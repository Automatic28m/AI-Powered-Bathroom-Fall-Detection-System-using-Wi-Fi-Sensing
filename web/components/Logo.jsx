// FallSense logo: a house with a Wi-Fi sign inside, drawn in the accent color.
// Same drawing as app/icon.svg (the browser tab icon).

/** @param {{ className?: string }} props */
export function LogoMark({ className = 'size-9' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`shrink-0 text-accent ${className}`}
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path d="M7 17.5 20 6l13 11.5V33H7z" strokeWidth="4" strokeLinejoin="round" />
      <path d="M13.5 22.5a9.5 9.5 0 0 1 13 0" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="20" cy="27" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** The mark, the name and what the system does @param {{ className?: string }} props */
export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <LogoMark />
      <span className="rail-text min-w-0 leading-tight">
        <b className="block text-xl font-semibold text-ink">FallSense</b>
        <span className="block whitespace-nowrap text-[12.5px] text-ink-subtle">
          เฝ้าระวังการล้มในห้องน้ำ
        </span>
      </span>
    </span>
  )
}
