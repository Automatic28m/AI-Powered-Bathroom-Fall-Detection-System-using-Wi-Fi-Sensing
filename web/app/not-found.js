// 404: a URL that doesn't exist, or a bathroom/house that was removed
import Link from 'next/link'
import { Home } from 'lucide-react'
import StatusPage from '@/components/StatusPage'

export const metadata = { title: 'ไม่พบหน้านี้ — FallSense' }

export default function NotFound() {
  return (
    <StatusPage code="404" title="ไม่พบหน้าที่ต้องการ" message="ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกย้ายไปแล้ว">
      {/* "/" sends each role to its own dashboard, or to /login */}
      <Link href="/" className="sedap-btn-primary">
        <Home className="size-4" />
        กลับหน้าหลัก
      </Link>
    </StatusPage>
  )
}
