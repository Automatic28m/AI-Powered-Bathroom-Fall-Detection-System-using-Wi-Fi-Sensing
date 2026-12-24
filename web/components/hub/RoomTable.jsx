'use client'

// Bathrooms on the dashboards. Choosing a row shows that room in the picture above.
// In a narrow card each row becomes a small block (app/hub.css .hub-rooms).
import { Bath } from 'lucide-react'
import StatusText from '@/components/StatusText'
import { TONES } from '@/lib/fall-tone'

/**
 * @typedef {object} RoomRow
 * @property {number} id
 * @property {string} name
 * @property {string} sub
 * @property {keyof typeof TONES} tone
 * @property {React.ReactNode[]} cells  one per header
 * @property {React.ReactNode} action
 */

/**
 * @param {{
 *   title: string,
 *   count?: string,
 *   tools?: React.ReactNode,
 *   headers: string[],
 *   actionHeader: string,
 *   rows: RoomRow[] | undefined,
 *   empty: React.ReactNode,
 *   selectedId: number | null,
 *   onSelect: (id: number) => void,
 * }} props  rows: undefined = loading; count: "5 ห้อง" beside the title
 */
export default function RoomTable({
  title,
  count,
  tools,
  headers,
  actionHeader,
  rows,
  empty,
  selectedId,
  onSelect,
}) {
  return (
    <section className="sedap-card hub-rooms-card">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-[17px] font-semibold text-ink">
          {title}
          {count && <span className="ml-3 text-sm font-normal text-accent-strong">{count}</span>}
        </h2>
        {tools}
      </div>
      {!rows ? (
        <div className="space-y-2 py-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-subtle" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-4 py-8 text-center text-ink-subtle">{empty}</div>
      ) : (
        <div className="hub-rooms">
          <table>
            <thead>
              <tr>
                <th>ห้องน้ำ</th>
                <th>สถานะ</th>
                {headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>{actionHeader}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const tone = TONES[r.tone]
                const selected = r.id === selectedId
                return (
                  <tr
                    key={r.id}
                    data-selected={selected || undefined}
                    onClick={() => onSelect(r.id)}
                  >
                    <td>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 text-left leading-snug"
                        aria-pressed={selected}
                        aria-label={`แสดง ${r.name} ในภาพ`}
                      >
                        <span className={`hub-room-icon ${tone.icon}`}>
                          <Bath className="size-[19px]" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink">{r.name}</span>
                          <span className="block truncate text-[13.5px] text-ink-subtle">
                            {r.sub}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td data-label="สถานะ">
                      <StatusText tone={tone.status} pulse={r.tone === 'recent'}>
                        {tone.label}
                      </StatusText>
                    </td>
                    {r.cells.map((cell, i) => (
                      <td key={headers[i]} data-label={headers[i]} className="tabular-nums">
                        {cell}
                      </td>
                    ))}
                    {/* The button here does its own thing, it does not choose the room */}
                    <td className="hub-rooms-act" onClick={(e) => e.stopPropagation()}>
                      {r.action}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
