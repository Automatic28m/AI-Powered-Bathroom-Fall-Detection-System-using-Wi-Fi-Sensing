// Form field: label, the control (children), then a hint or an error

/**
 * @param {{
 *   id: string,
 *   label: string,
 *   error?: string,
 *   hint?: React.ReactNode,
 *   className?: string,
 *   children: React.ReactNode,
 * }} props
 */
export default function Field({ id, label, error, hint, className = '', children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-sm text-danger-strong">{error}</p>
      ) : (
        hint && <p className="mt-1 text-[13.5px] text-ink-subtle">{hint}</p>
      )}
    </div>
  )
}
