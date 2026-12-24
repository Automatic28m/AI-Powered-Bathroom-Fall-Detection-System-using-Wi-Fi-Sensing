// On/off switch. The 44 px tall button gives a thumb enough room.

/**
 * @param {{ on: boolean, label: string, onClick: () => void, disabled?: boolean }} props
 */
export default function Switch({ on, label, onClick, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-11 shrink-0 items-center disabled:opacity-60"
    >
      <span
        className={`inline-flex h-7 w-12 items-center rounded-full transition-colors ${
          on ? '[background:var(--violet)]' : 'bg-line-strong'
        }`}
      >
        <span
          className={`size-5 rounded-full bg-white shadow transition-transform ${
            on ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  )
}
