'use client'

// Shared AppShell: navy Sidebar + Topbar + main canvas ("Midnight Sidebar" theme)
import { useState } from 'react'
import FallAlertBanner from './falls/FallAlertBanner'
import { FallAlertsProvider } from './falls/FallAlertsProvider'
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
    <FallAlertsProvider>
      <div className="min-h-dvh bg-page lg:grid lg:grid-cols-[16rem_1fr]">
        <Sidebar
          role={role}
          userName={userName}
          roleLabel={roleLabel}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
        <div className="min-w-0 px-4 pb-10 pt-6 sm:px-6 lg:px-9 lg:pt-7">
          <Topbar role={role} userName={userName} onMenuOpen={() => setSidebarOpen(true)} />
          <FallAlertBanner />
          <main>{children}</main>
        </div>
      </div>
    </FallAlertsProvider>
  )
}
