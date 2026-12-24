// Full-page message in the FallSense style, for 404 and unexpected errors
import Logo from '@/components/Logo'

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
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="scene" aria-hidden="true" />
      <div className="sedap-card w-full max-w-md animate-pop-in !p-8 text-center sm:!p-10">
        <Logo className="text-left" />
        <p className="mt-8 text-6xl font-medium leading-none text-accent-strong">{code}</p>
        <h1 className="mt-4 text-xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-ink-subtle">{message}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </main>
  )
}
