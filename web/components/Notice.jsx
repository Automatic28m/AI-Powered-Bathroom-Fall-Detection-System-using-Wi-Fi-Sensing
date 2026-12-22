'use client'

// Success / error messages after an action. By default a toast that floats at the
// bottom right and hides itself after a few seconds. `inline` keeps the old box
// above the table, for errors that stay until the problem is fixed.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import Portal from '@/components/Portal'

/** @typedef {{ message: string, tone: 'ok' | 'error' } | null} NoticeState */

/** @returns {[NoticeState, (message: string, tone?: 'ok' | 'error') => void, () => void]} */
export function useNotice() {
  const [notice, setNotice] = useState(/** @type {NoticeState} */ (null))
  /** @type {React.MutableRefObject<ReturnType<typeof setTimeout> | undefined>} */
  const timer = useRef(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const flash = useCallback(
    /** @param {string} message @param {'ok' | 'error'} [tone] */
    (message, tone = 'ok') => {
      clearTimeout(timer.current)
      setNotice({ message, tone })
      timer.current = setTimeout(() => setNotice(null), tone === 'error' ? 5000 : 3000)
    },
    []
  )
  const close = useCallback(() => {
    clearTimeout(timer.current)
    setNotice(null)
  }, [])
  return [notice, flash, close]
}

/**
 * @param {{ notice: NoticeState, inline?: boolean, onClose?: () => void }} props
 */
export default function Notice({ notice, inline = false, onClose }) {
  if (!notice) return null
  const error = notice.tone === 'error'

  if (inline) {
    return (
      <p
        role={error ? 'alert' : 'status'}
        className={`rounded-xl px-4 py-3 text-sm font-medium ${
          error ? 'bg-danger/15 text-danger-strong' : 'bg-primary/15 text-primary-strong'
        }`}
      >
        {notice.message}
      </p>
    )
  }

  const Icon = error ? AlertCircle : CheckCircle2
  return (
    <Portal>
      <div
        role={error ? 'alert' : 'status'}
        // key: the slide-in plays again for each new message
        key={notice.message}
        className="fixed bottom-24 right-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm animate-toast-in items-start gap-3 glass rounded-2xl p-4 shadow-pop sm:right-6 lg:bottom-6"
      >
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
            error ? 'bg-danger/15 text-danger-strong' : 'bg-primary/15 text-primary-strong'
          }`}
        >
          <Icon className="size-5" />
        </span>
        <p className="min-w-0 flex-1 pt-1 text-sm font-medium text-ink">{notice.message}</p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="-m-1 shrink-0 rounded-lg p-1 text-ink-subtle hover:bg-subtle hover:text-ink-muted"
            aria-label="ปิดข้อความ"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    </Portal>
  )
}

/** Red error box inside a form. @param {{ message: string }} props */
export function FormError({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
      {message}
    </p>
  )
}
