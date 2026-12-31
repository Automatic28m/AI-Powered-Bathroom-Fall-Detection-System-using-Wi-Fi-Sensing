// /home/bathrooms: the user's watched bathrooms in plain words, with the 3D room
import MyBathrooms from '@/components/home/MyBathrooms'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'ห้องน้ำของฉัน — FallSense' }

export default async function MyBathroomsPage() {
  await requirePageRole('user')
  return <MyBathrooms />
}
