// Root layout — "Glass Bathroom" theme (light + dark): Wix Madefor Display for Latin
// letters and numbers, IBM Plex Sans Thai for Thai. See docs/DesignSystem.md §3

import { IBM_Plex_Sans_Thai, Wix_Madefor_Display } from 'next/font/google'
import { THEME_INIT_SCRIPT } from '@/lib/theme'
import './globals.css'

const plexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex-thai',
})

const wix = Wix_Madefor_Display({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-wix',
})

/** @type {import('next').Metadata} */
export const metadata = {
  title: 'FallSense — ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ',
  description: 'Real-time bathroom fall detection using Wi-Fi CSI and VLM',
}

/**
 * @param {{ children: React.ReactNode }} props
 */
export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: THEME_INIT_SCRIPT adds the "dark" class (and data-rail) before React loads
    <html lang="th" className={`${plexThai.variable} ${wix.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets light/dark before the first paint, so the page never flashes the wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-page font-sans text-ink antialiased">{children}</body>
    </html>
  )
}
