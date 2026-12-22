'use client'

// Inside the fall details: the family says whether the fall was real or a false alarm,
// with an optional note (PUT /api/fall-events/:id/review). Admins see the answer only.
import { useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import ReviewBadge from '@/components/falls/ReviewBadge'
import { FormError } from '@/components/Notice'
import { apiRequest, fieldErrorsOf } from '@/lib/client-api'
import { formatDateTime } from '@/lib/format'

/**
 * @typedef {import('@/lib/fall-events').FallEventItem} FallEventItem
 * @typedef {import('@/lib/fall-events').FallReviewItem} FallReviewItem
 */

const CHOICES = /** @type {const} */ ([
  {
    value: 'real',
    label: 'ล้มจริง',
    icon: CheckCircle2,
    on: 'border-danger bg-danger/15 text-danger-strong',
  },
  {
    value: 'false_alarm',
    label: 'แจ้งเตือนผิด',
    icon: XCircle,
    on: 'border-ink bg-subtle text-ink',
  },
])

/** @param {{ event: FallEventItem }} props */
export default function FallReview({ event }) {
  const { canReview } = useFallAlerts()
  const [review, setReview] = useState(event.review ?? null)

  return (
    <section className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          {canReview ? 'เกิดการล้มจริงหรือไม่' : 'ผลตรวจสอบจากญาติ'}
        </h3>
        <ReviewBadge review={review} />
      </div>
      {review && (
        <p className="mt-1 text-xs text-ink-subtle">
          โดย {review.reviewedBy?.fullName ?? 'บัญชีที่ถูกลบแล้ว'} · {formatDateTime(review.updatedAt)}
        </p>
      )}
      {canReview ? (
        <ReviewForm key={review?.verdict} event={event} review={review} onChange={setReview} />
      ) : (
        review?.note && (
          <p className="mt-3 whitespace-pre-line break-words text-sm text-ink-muted">
            {review.note}
          </p>
        )
      )}
    </section>
  )
}

/**
 * @param {{
 *   event: FallEventItem,
 *   review: FallReviewItem | null,
 *   onChange: (review: FallReviewItem | null) => void,
 * }} props
 */
function ReviewForm({ event, review, onChange }) {
  const { publishReview } = useFallAlerts()
  const [verdict, setVerdict] = useState(review?.verdict ?? null)
  const [note, setNote] = useState(review?.note ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const changed = verdict !== (review?.verdict ?? null) || note.trim() !== (review?.note ?? '')

  /** @param {'PUT' | 'DELETE'} method */
  async function send(method) {
    setPending(true)
    setError('')
    const res = await apiRequest(`/api/fall-events/${event.id}/review`, {
      method,
      body: method === 'PUT' ? { verdict, note } : undefined,
    })
    setPending(false)
    if (!res.ok) {
      setError(Object.values(fieldErrorsOf(res.error))[0] ?? res.error.message)
      return
    }
    onChange(res.data.review)
    publishReview(res.data)
  }

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        send('PUT')
      }}
    >
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="ผลตรวจสอบ">
        {CHOICES.map(({ value, label, icon: Icon, on }) => (
          <button
            key={value}
            type="button"
            aria-pressed={verdict === value}
            onClick={() => setVerdict(value)}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl border-2 text-sm font-semibold transition-colors ${
              verdict === value ? on : 'border-line text-ink-muted hover:border-line-strong'
            }`}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={500}
        placeholder="หมายเหตุ เช่น ลื่นตอนลุกจากโถ (ไม่บังคับ)"
        aria-label="หมายเหตุ"
        className="sedap-input h-auto py-3"
      />
      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {review ? (
          <button
            type="button"
            onClick={() => send('DELETE')}
            disabled={pending}
            className="h-11 px-1 text-sm font-medium text-ink-subtle hover:text-ink hover:underline"
          >
            ล้างคำตอบ
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="sedap-btn-primary h-11"
          disabled={pending || !verdict || !changed}
        >
          {pending ? 'กำลังบันทึก…' : 'บันทึกผล'}
        </button>
      </div>
    </form>
  )
}
