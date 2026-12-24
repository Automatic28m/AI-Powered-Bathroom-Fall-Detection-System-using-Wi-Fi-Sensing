// The user's menu, shared by the sidebar (computer) and the bottom menu (phone)
import { Bell, Heart, House, UserRound } from 'lucide-react'

export const USER_NAV = [
  { href: '/home', label: 'บ้านของฉัน', short: 'บ้าน', icon: House },
  { href: '/home/alerts', label: 'ตั้งค่าการแจ้งเตือน', short: 'แจ้งเตือน', icon: Bell },
  { href: '/home/first-aid', label: 'คู่มือปฐมพยาบาล', short: 'ปฐมพยาบาล', icon: Heart },
  { href: '/home/profile', label: 'บัญชีของฉัน', short: 'บัญชี', icon: UserRound },
]
