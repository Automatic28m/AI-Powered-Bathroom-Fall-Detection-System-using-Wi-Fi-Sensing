// /admin/falls — WA-16 full fall history (Wireframes.md §2, §9)
import FallHistory from '@/components/falls/FallHistory'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'ประวัติการล้ม — FallWatch.' }

export default async function FallHistoryPage() {
  await requirePageRole('admin')
  return <FallHistory />
}
