'use client'

// Table of fall events (WA-16, WU-2): time, house, bathroom, AI confidence, the family's
// answer (real or false alarm), and a button to the details with the heatmap.
// Rows that arrived over SSE since the page opened are tinted red.
import { useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import HeatmapModal from '@/components/falls/HeatmapModal'
import ReviewBadge from '@/components/falls/ReviewBadge'
import TestFallBadge from '@/components/falls/TestFallBadge'
import TableStates, { TD, TH } from '@/components/TableStates'
import { formatConfidence } from '@/lib/fall-display'
import { formatDateTime } from '@/lib/format'

/**
 * @param {{
 *   items: import('@/lib/fall-events').FallEventItem[],
 *   loading: boolean,
 *   error: string,
 *   emptyText: string,
 *   showHouse?: boolean,
 *   newIds?: Set<number>,
 * }} props
 */
export default function FallTable({
  items,
  loading,
  error,
  emptyText,
  showHouse = true,
  newIds = new Set(),
}) {
  const { canReview } = useFallAlerts()
  const [viewing, setViewing] = useState(
    /** @type {import('@/lib/fall-events').FallEventItem | null} */ (null)
  )
  const cols = showHouse ? 6 : 5

  return (
    <>
      <div className="card-table fall-cards relative">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-subtle/60 text-xs font-semibold uppercase text-ink-muted">
            <tr>
              <th className={TH}>วันเวลา</th>
              {showHouse && <th className={TH}>บ้าน</th>}
              <th className={TH}>ห้องน้ำ</th>
              <th className={TH}>ความเชื่อมั่น AI</th>
              <th className={TH}>ผลตรวจสอบ</th>
              <th className={`${TH} text-right`}>รายละเอียด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            <TableStates
              colSpan={cols}
              loading={loading}
              error={error}
              empty={items.length === 0}
              emptyText={emptyText}
            />
            {items.map((e) => (
              <tr key={e.id} className={newIds.has(e.id) ? 'bg-danger/10' : 'hover:bg-subtle/50'}>
                <td className={`${TD} fall-when whitespace-nowrap text-ink`}>
                  {formatDateTime(e.detectedAt)}
                  {newIds.has(e.id) && (
                    <span className="ml-2 inline-flex rounded-full bg-danger/15 px-2 py-0.5 text-[10px] font-semibold text-danger-strong">
                      ใหม่
                    </span>
                  )}
                </td>
                {showHouse && (
                  <td className={`${TD} font-semibold text-ink-muted`}>{e.bathroom.house.name}</td>
                )}
                <td className={`${TD} text-ink`}>
                  {e.bathroom.name}
                  <TestFallBadge event={e} className="ml-2" />
                </td>
                <td
                  data-label="ความเชื่อมั่น AI"
                  className={`${TD} font-semibold tabular-nums text-ink`}
                >
                  {formatConfidence(e.confidence)}
                </td>
                <td className={`${TD} fall-answer`}>
                  <ReviewBadge review={e.review} />
                </td>
                <td className={`${TD} fall-open text-right`}>
                  <button
                    type="button"
                    onClick={() => setViewing(e)}
                    className="sedap-btn-outline h-10 px-3 text-xs"
                  >
                    <ImageIcon className="size-4" />
                    {canReview && !e.review ? 'ยืนยันผล' : 'ดูรายละเอียด'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HeatmapModal event={viewing} onClose={() => setViewing(null)} />
    </>
  )
}
