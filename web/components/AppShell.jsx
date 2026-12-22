'use client'

// Shared AppShell ("Glass Bathroom" theme): the bathroom picture fixed behind
// everything (.scene, app/globals.css), a floating glass Sidebar that folds to a rail,
// the Topbar and the page. Pages fade in on each route change (app/*/template.js).
import { useState } from 'react'
import FallAlertBanner from './falls/FallAlertBanner'
import { FallAlertsProvider } from './falls/FallAlertsProvider'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

/**
 * @param {{ role: 'admin' | 'user', userName?: string, children: React.ReactNode }} props
 */
export default function AppShell({ role, userName, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const roleLabel = role === 'admin' ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'

  return (
    // One SSE connection for the whole shell: banner + bell + pages share it
    <FallAlertsProvider role={role}>
      <div className="scene" aria-hidden="true" />
      <div className="shell min-h-dvh">
        <Sidebar
          role={role}
          userName={userName}
          roleLabel={roleLabel}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        {/* On a phone the bottom menu covers the last few rem of the user pages */}
        <div
          className={`min-w-0 px-3 pt-4 sm:px-6 sm:pt-5 lg:pb-10 lg:pl-3 lg:pr-8 lg:pt-6 ${
            role === 'user' ? 'pb-28' : 'pb-10'
          }`}
        >
          <Topbar role={role} userName={userName} onMenuOpen={() => setSidebarOpen(true)} />
          <FallAlertBanner />
          <main>{children}</main>
        </div>
      </div>
      {role === 'user' && <BottomNav />}
    </FallAlertsProvider>
  )
}
