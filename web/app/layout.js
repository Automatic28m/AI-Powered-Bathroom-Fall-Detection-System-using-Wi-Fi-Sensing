// Root layout — "Midnight Sidebar" theme (light + dark) with IBM Plex Sans Thai + Space Grotesk
// See docs/DesignSystem.md §3

import { IBM_Plex_Sans_Thai, Space_Grotesk } from 'next/font/google'
import { THEME_INIT_SCRIPT } from '@/lib/theme'
import './globals.css'

const plexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex-thai',
})

const grotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-grotesk',
})

/** @type {import('next').Metadata} */
export const metadata = {
  title: 'FallWatch. — ระบบตรวจจับการล้มอัจฉริยะด้วยคลื่นไวไฟ',
  description: 'Real-time bathroom fall detection using Wi-Fi CSI and VLM',
}

/**
 * @param {{ children: React.ReactNode }} props
 */
export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: THEME_INIT_SCRIPT adds the "dark" class before React loads
    <html lang="th" className={`${plexThai.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets light/dark before the first paint, so the page never flashes the wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-page font-sans text-ink antialiased">{children}</body>
    </html>
  )
}
