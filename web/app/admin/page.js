// /admin — WA-16 dashboard (Wireframes.md §2)
import FallDashboard from '@/components/falls/FallDashboard'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'ภาพรวมระบบ — FallWatch.' }

export default async function AdminDashboardPage() {
  const user = await requirePageRole('admin')
  return <FallDashboard userName={user.fullName} />
}
