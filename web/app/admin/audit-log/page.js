// /admin/audit-log — WA-17 (Wireframes.md §7)
import AuditLogViewer from '@/components/audit/AuditLogViewer'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'บันทึกการใช้งาน — FallWatch.' }

export default async function AuditLogPage() {
  await requirePageRole('admin')
  return <AuditLogViewer />
}
