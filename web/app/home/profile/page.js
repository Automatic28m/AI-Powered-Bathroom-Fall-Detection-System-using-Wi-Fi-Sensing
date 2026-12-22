// /home/profile: the user's own details and password
import ProfileSettings from '@/components/home/ProfileSettings'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'บัญชีของฉัน — FallSense' }

export default async function ProfilePage() {
  await requirePageRole('user')
  return <ProfileSettings />
}
