// A status in a table or a card: a colored dot and the words

const TONES = {
  ok: 'text-primary-strong',
  warn: 'text-warning-strong',
  bad: 'text-danger-strong',
  accent: 'text-accent-strong',
  off: 'text-ink-subtle',
}

/**
 * @param {{
 *   tone: keyof typeof TONES,
 *   pulse?: boolean,
 *   title?: string,
 *   className?: string,
 *   children: React.ReactNode,
 * }} props  pulse: rings around the dot, for something that just happened
 */
export default function StatusText({ tone, pulse = false, title, className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap ${TONES[tone]} ${className}`}
      title={title}
    >
      <span className="relative flex size-2 shrink-0" aria-hidden="true">
        {pulse && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-70" />
        )}
        <span className="relative inline-flex size-2 rounded-full bg-current" />
      </span>
      {children}
    </span>
  )
}
