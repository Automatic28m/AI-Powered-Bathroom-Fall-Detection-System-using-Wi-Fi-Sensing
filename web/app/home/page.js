// /home — WU-2 user overview (Wireframes.md §8)
import UserHome from '@/components/home/UserHome'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'บ้านของฉัน — FallSense' }

export default async function UserHomePage() {
  const user = await requirePageRole('user')
  return <UserHome userName={user.fullName} />
}
