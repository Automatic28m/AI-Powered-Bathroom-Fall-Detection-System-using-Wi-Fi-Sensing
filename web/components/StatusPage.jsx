// Full-page message in the FallSense style, for 404 and unexpected errors
import Mascot from '@/components/Mascot'
import { LogoText } from '@/components/Logo'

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
      <div className="sedap-card w-full max-w-md animate-pop-in p-8 text-center sm:p-10">
        <Mascot mood="worried" className="mx-auto w-28" />
        <p className="text-gradient mt-4 font-brand text-6xl font-bold leading-none">{code}</p>
        <h1 className="mt-4 font-brand text-xl font-bold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-subtle">{message}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
        <LogoText className="mt-8 block text-sm text-ink-subtle" />
      </div>
    </main>
  )
}
