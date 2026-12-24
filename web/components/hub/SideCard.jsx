// Card and button tile for the right column of the dashboards
import Link from 'next/link'

/**
 * @param {{
 *   title: string,
 *   note?: React.ReactNode,
 *   right?: React.ReactNode,
 *   children: React.ReactNode,
 * }} props  note: at the right edge, or after the title when `right` has something
 */
export default function SideCard({ title, note, right, children }) {
  return (
    <section className="sedap-card hub-side-card">
      <div className="mb-1.5 flex min-h-8 items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-[15.5px] font-semibold text-ink">
          {title}
          {note && right && <span className="ml-2 font-normal text-ink-subtle">{note}</span>}
        </h2>
        {right ?? (
          <span className="min-w-0 max-w-[50%] truncate text-sm text-ink-subtle">{note}</span>
        )}
      </div>
      {children}
    </section>
  )
}

/**
 * @param {{
 *   icon: React.ComponentType<{ className?: string }>,
 *   title: React.ReactNode,
 *   note?: string,
 *   onClick?: () => void,
 *   href?: string,
 *   disabled?: boolean,
 *   on?: boolean,
 *   pressed?: boolean,
 *   hint?: string,
 * }} props  on: filled violet
 */
export function SideTile({ icon: Icon, title, note, onClick, href, disabled, on, pressed, hint }) {
  const className = `hub-tile ${on ? 'hub-tile-on' : ''}`
  const body = (
    <>
      <Icon className="size-[19px] shrink-0" />
      <span className="min-w-0">
        <b>{title}</b>
        {note && <em>{note}</em>}
      </span>
    </>
  )
  if (href) {
    return (
      <Link href={href} className={className} title={hint}>
        {body}
      </Link>
    )
  }
  if (!onClick) return <div className={className}>{body}</div>
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      title={hint}
    >
      {body}
    </button>
  )
}
