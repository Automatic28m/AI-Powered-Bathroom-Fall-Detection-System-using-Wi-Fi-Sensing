// Full-page message in the FallSense style, for 404 and unexpected errors
import { Wifi } from 'lucide-react'

/**
 * @param {{
 *   code: string,
 *   title: string,
 *   message: string,
 *   children?: React.ReactNode,
 * }} props  children: the buttons
 */
export default function StatusPage({ code, title, message, children }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-page p-6">
      <div className="sedap-card w-full max-w-md animate-fade-in p-8 text-center sm:p-10">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-nav text-emerald-400">
          <Wifi className="size-7" />
        </span>
        <p className="mt-6 font-brand text-6xl font-bold leading-none text-primary">{code}</p>
        <h1 className="mt-4 text-xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-subtle">{message}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
        <p className="mt-8 font-brand text-sm font-bold text-ink-subtle">FallSense</p>
      </div>
    </main>
  )
}
