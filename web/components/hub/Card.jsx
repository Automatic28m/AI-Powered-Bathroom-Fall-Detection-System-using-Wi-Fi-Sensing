// Card with a title, an optional line under it and tools on the right

/**
 * @param {{
 *   title: React.ReactNode,
 *   sub?: React.ReactNode,
 *   tools?: React.ReactNode,
 *   danger?: boolean,
 *   className?: string,
 *   ref?: React.Ref<HTMLElement>,
 *   children: React.ReactNode,
 * }} props
 */
export default function Card({ title, sub, tools, danger, className = '', ref, children }) {
  return (
    <section ref={ref} className={`sedap-card ${className}`}>
      <div className="mb-3.5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`text-base font-semibold ${danger ? 'text-danger-strong' : 'text-ink'}`}>
            {title}
          </h2>
          {sub && <p className="text-sm text-ink-subtle">{sub}</p>}
        </div>
        {tools}
      </div>
      {children}
    </section>
  )
}
