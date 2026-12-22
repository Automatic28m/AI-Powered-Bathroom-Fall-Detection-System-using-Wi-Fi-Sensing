// /home/first-aid: what to do when someone has fallen
import FirstAidGuide from '@/components/home/FirstAidGuide'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'คู่มือปฐมพยาบาล — FallSense' }

export default async function FirstAidPage() {
  await requirePageRole('user')
  return <FirstAidGuide />
}
