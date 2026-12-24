'use client'

// Modal: dimmed backdrop + solid card. Closes on Escape or backdrop click.
import { useEffect } from 'react'
import { X } from 'lucide-react'
import Portal from '@/components/Portal'

/**
 * @param {{
 *   open: boolean,
 *   title: string,
 *   onClose: () => void,
 *   children: React.ReactNode,
 *   maxWidth?: string,
 *   className?: string,
 * }} props
 */
export default function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
  className = '',
}) {
  useEffect(() => {
    if (!open) return undefined
    /** @param {KeyboardEvent} e */
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-3 sm:items-center sm:p-4">
        <div
          className="fixed inset-0 animate-fade-in bg-[#030612]/65 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`sedap-card w-full ${maxWidth} animate-pop-in !rounded-[22px] !border-line-strong/60 !p-5 !shadow-pop sm:!p-6 ${className}`}
        >
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-[19px] font-semibold leading-snug text-ink">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="icon-act !size-11 [&>svg]:transition-transform hover:[&>svg]:rotate-90"
              aria-label="ปิด"
            >
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </Portal>
  )
}
