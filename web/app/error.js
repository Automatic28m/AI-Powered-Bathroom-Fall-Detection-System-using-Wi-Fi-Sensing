'use client'

// Unexpected error while rendering a page. API errors are shown inside each page;
// this only catches bugs and server failures, so the user never sees a blank page.
import { useEffect } from 'react'
import Link from 'next/link'
import { Home, RotateCw } from 'lucide-react'
import StatusPage from '@/components/StatusPage'

/** @param {{ error: Error & { digest?: string }, reset: () => void }} props */
export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <StatusPage
      code="ขออภัย"
      title="เกิดข้อผิดพลาดที่ไม่คาดคิด"
      message={
        error.digest
          ? `กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ ให้แจ้งผู้ดูแลระบบพร้อมรหัส ${error.digest}`
          : 'กรุณาลองใหม่อีกครั้ง หากยังไม่ได้ ให้แจ้งผู้ดูแลระบบ'
      }
    >
      <button type="button" onClick={reset} className="sedap-btn-primary">
        <RotateCw className="size-4" />
        ลองใหม่
      </button>
      <Link href="/" className="sedap-btn-outline h-12">
        <Home className="size-4" />
        กลับหน้าหลัก
      </Link>
    </StatusPage>
  )
}
