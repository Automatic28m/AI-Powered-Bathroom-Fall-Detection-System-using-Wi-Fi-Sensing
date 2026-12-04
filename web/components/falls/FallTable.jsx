'use client'

// Table of fall events (WA-16, WU-2): time, house, bathroom, AI confidence, heatmap.
// Rows that arrived over SSE since the page opened are tinted red.
import { useState } from 'react'
import { ImageIcon } from 'lucide-react'
import HeatmapModal from '@/components/falls/HeatmapModal'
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
  const [viewing, setViewing] = useState(
    /** @type {import('@/lib/fall-events').FallEventItem | null} */ (null)
  )
  const cols = showHouse ? 5 : 4

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-[#f3f2f7]/60 text-xs font-semibold uppercase text-[#464255]">
            <tr>
              <th className={TH}>วันเวลา</th>
              {showHouse && <th className={TH}>บ้าน</th>}
              <th className={TH}>ห้องน้ำ</th>
              <th className={TH}>ความเชื่อมั่น</th>
              <th className={`${TH} text-right`}>ภาพ DAPD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ebebeb]">
            <TableStates
              colSpan={cols}
              loading={loading}
              error={error}
              empty={items.length === 0}
              emptyText={emptyText}
            />
            {items.map((e) => (
              <tr
                key={e.id}
                className={newIds.has(e.id) ? 'bg-[#ff5b5b]/10' : 'hover:bg-[#f3f2f7]/50'}
              >
                <td className={`${TD} whitespace-nowrap text-[#333333]`}>
                  {formatDateTime(e.detectedAt)}
                  {newIds.has(e.id) && (
                    <span className="ml-2 inline-flex rounded-full bg-[#ff5b5b]/15 px-2 py-0.5 text-[10px] font-semibold text-[#e64545]">
                      ใหม่
                    </span>
                  )}
                </td>
                {showHouse && (
                  <td className={`${TD} font-semibold text-[#464255]`}>{e.bathroom.house.name}</td>
                )}
                <td className={`${TD} text-[#333333]`}>{e.bathroom.name}</td>
                <td className={TD}>
                  <span className="inline-flex items-center rounded-full bg-[#ff5b5b]/15 px-3 py-1 text-xs font-semibold text-[#e64545]">
                    พบการล้ม {formatConfidence(e.confidence)}
                  </span>
                </td>
                <td className={`${TD} text-right`}>
                  <button
                    type="button"
                    onClick={() => setViewing(e)}
                    className="sedap-btn-outline h-9 px-3 text-xs"
                  >
                    <ImageIcon className="size-4" />
                    ดู Heatmap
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
