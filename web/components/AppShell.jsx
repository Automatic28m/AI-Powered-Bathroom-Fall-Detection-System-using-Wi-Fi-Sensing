'use client'

// Shared AppShell ("Night Hub" theme): one console in a rounded frame that fills the
// screen, with the Sidebar (folds to a rail) and a page area that scrolls by itself.
// Below lg the frame is gone and the page scrolls as usual. Styles: app/hub.css.
// Pages fade in on each route change (app/*/template.js).
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import FallAlertBanner from './falls/FallAlertBanner'
import { FallAlertsProvider, useFallAlerts } from './falls/FallAlertsProvider'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { useDueCalibration } from '@/lib/use-due-calibration'

/** @typedef {{ role: 'admin' | 'user', userName?: string, children: React.ReactNode }} ShellProps */

/** @param {ShellProps} props */
export default function AppShell(props) {
  return (
    // One SSE connection for the whole shell: banner + bell + pages share it
    <FallAlertsProvider role={props.role}>
      <Shell {...props} />
    </FallAlertsProvider>
  )
}

/** Light on a card that follows the mouse (.sedap-card::before) @param {React.PointerEvent} e */
function moveCardLight(e) {
  if (e.pointerType === 'touch' || !(e.target instanceof Element)) return
  const card = /** @type {HTMLElement | null} */ (e.target.closest('.sedap-card'))
  if (!card) return
  const box = card.getBoundingClientRect()
  card.style.setProperty('--mx', `${Math.round(e.clientX - box.left)}px`)
  card.style.setProperty('--my', `${Math.round(e.clientY - box.top)}px`)
}

/** @param {ShellProps} props */
function Shell({ role, userName, children }) {
  const pathname = usePathname()
  const { alerts } = useFallAlerts()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const dueCount = useDueCalibration(role === 'admin')
  const scroller = useRef(/** @type {HTMLDivElement | null} */ (null))
  const isHome = pathname === '/admin' || pathname === '/home'

  // The page area scrolls, not the window, so Next.js does not reset it
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [pathname])

  return (
    <div className="hub-outer">
      <div className="hub-frame">
        <div className="hub-app shell">
          <Sidebar
            role={role}
            userName={userName}
            roleLabel={role === 'admin' ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            badges={{ falls: alerts.length, due: dueCount }}
          />
          <div
            ref={scroller}
            className="hub-main"
            data-home={isHome || undefined}
            data-alerts={alerts.length > 0 || undefined}
            data-role={role}
            onPointerMove={moveCardLight}
          >
            {!isHome && <div className="hub-ban" aria-hidden="true" />}
            <Topbar role={role} onMenuOpen={() => setSidebarOpen(true)} />
            <div className="hub-alerts">
              <FallAlertBanner />
            </div>
            <main className="hub-page">{children}</main>
          </div>
        </div>
      </div>
      {role === 'user' && <BottomNav />}
    </div>
  )
}
