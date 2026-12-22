'use client'

// Opens the browser's print window, where "Save as PDF" is one of the printers
import { Printer } from 'lucide-react'

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neutral-900 px-5 text-sm font-semibold text-white hover:bg-neutral-700"
    >
      <Printer className="size-4" /> พิมพ์ / บันทึก PDF
    </button>
  )
}
