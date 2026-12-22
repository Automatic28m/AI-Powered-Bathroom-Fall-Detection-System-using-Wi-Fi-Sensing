// /admin — WA-16 dashboard (Wireframes.md §2)
import FallDashboard from '@/components/falls/FallDashboard'
import { requirePageRole } from '@/lib/session'
import { simulationAllowed } from '@/lib/simulation'

export const metadata = { title: 'ภาพรวมระบบ — FallSense' }

export default async function AdminDashboardPage() {
  const user = await requirePageRole('admin')
  return <FallDashboard userName={user.fullName} canSimulate={simulationAllowed()} />
}
