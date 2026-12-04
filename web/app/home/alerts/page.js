// /home/alerts — WU-3, WU-4 alert settings (Wireframes.md §8)
import AlertSettings from '@/components/home/AlertSettings'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'ตั้งค่าการแจ้งเตือน — FallWatch.' }

export default async function AlertSettingsPage() {
  await requirePageRole('user')
  return <AlertSettings />
}
