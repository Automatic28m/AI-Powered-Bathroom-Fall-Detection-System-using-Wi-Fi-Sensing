'use client'

// Table of fall events (WA-16, WU-2): time, house, bathroom, AI confidence, the family's
// answer (real or false alarm), and a button to the details with the heatmap.
// Rows that arrived over SSE since the page opened are tinted red.
import { useState } from 'react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import HeatmapModal from '@/components/falls/HeatmapModal'
import ReviewBadge from '@/components/falls/ReviewBadge'
import TestFallBadge from '@/components/falls/TestFallBadge'
import TableStates from '@/components/TableStates'
import { formatConfidence, formatTime } from '@/lib/fall-display'
import { formatDate } from '@/lib/format'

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
      <div className="card-table fall-cards">
        <table className="min-w-[640px]">
          <thead>
            <tr>
              <th>วันเวลา</th>
              {showHouse && <th>บ้าน</th>}
              <th>ห้องน้ำ</th>
              <th>ความเชื่อมั่น AI</th>
              <th>ผลตรวจสอบ</th>
              <th>รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            <TableStates
              colSpan={cols}
              loading={loading}
              error={error}
              empty={items.length === 0}
              emptyText={emptyText}
            />
            {items.map((e) => (
              <tr key={e.id} className={newIds.has(e.id) ? 'hub-new' : undefined}>
                <td className="fall-when whitespace-nowrap tabular-nums">
                  <b className="font-semibold">{formatDate(e.detectedAt)}</b>{' '}
                  {formatTime(e.detectedAt).replace(' น.', '')}
                  {newIds.has(e.id) && (
                    <span className="ml-2 text-[13px] font-semibold text-danger-strong">ใหม่</span>
                  )}
                </td>
                {showHouse && <td>{e.bathroom.house.name}</td>}
                <td>
                  {e.bathroom.name}
                  <TestFallBadge event={e} className="ml-2" />
                </td>
                <td data-label="ความเชื่อมั่น AI" className="tabular-nums">
                  {formatConfidence(e.confidence)}
                </td>
                <td className="fall-answer">
                  <ReviewBadge review={e.review} />
                </td>
                <td className="fall-open">
                  <button
                    type="button"
                    onClick={() => setViewing(e)}
                    className="sedap-btn-outline h-9 px-3"
                  >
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
