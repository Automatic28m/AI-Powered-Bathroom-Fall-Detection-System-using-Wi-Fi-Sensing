// /home — WU-2 user overview (Wireframes.md §8)
import UserHome from '@/components/home/UserHome'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'บ้านของฉัน — FallWatch.' }

export default async function UserHomePage() {
  await requirePageRole('user')
  return <UserHome />
}
