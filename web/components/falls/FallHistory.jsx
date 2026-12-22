'use client'

// /admin/falls: the full fall history of every house (WA-16) with date and time,
// house, bathroom and the DAPD heatmap. Filters: house, bathroom, Bangkok date range,
// and a weekday + 6-hour slot, set by clicking a cell of the dashboard matrix
// (/admin/falls?weekday=&slot=&from=&houseId=&bathroomId=), shown as a removable chip.
// The same filters go to the CSV file and the printable report.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Clock, Download, Printer, RotateCcw, X } from 'lucide-react'
import { useBathroomOptions } from '@/components/bathrooms/useBathroomOptions'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import Pagination from '@/components/Pagination'
import { cellLabel } from '@/lib/fall-matrix'
import { useList } from '@/lib/use-list'

const PAGE_SIZE = 20
// On a phone each date gets its own line
const DATE_LABEL = 'flex basis-full items-center gap-2 text-sm text-ink-subtle sm:flex-1 sm:basis-0'

/**
 * Filters from the URL; anything missing is ''. A cell needs both weekday and slot.
 * @typedef {{
 *   houseId?: string, bathroomId?: string, from?: string, to?: string,
 *   cell?: import('@/lib/fall-matrix').MatrixCell | null,
 * }} HistoryFilters
 */

/** @param {{ initial?: HistoryFilters }} props */
export default function FallHistory({ initial = {} }) {
  const [page, setPage] = useState(1)
  const [houseId, setHouseId] = useState(initial.houseId ?? '')
  const [bathroomId, setBathroomId] = useState(initial.bathroomId ?? '')
  const [from, setFrom] = useState(initial.from ?? '')
  const [to, setTo] = useState(initial.to ?? '')
  const [cell, setCell] = useState(initial.cell ?? null)
  const { houses } = useHouseOptions()
  const bathrooms = useBathroomOptions(houseId)
  const badRange = Boolean(from && to && from > to)
  // Same falls as the matrix cell counted: false alarms left out
  const cellQuery = cell ? { weekday: cell.weekday, slot: cell.slot, counted: 1 } : {}
  const { data, loading, error, reload } = useList(
    '/api/fall-events',
    badRange
      ? { page, pageSize: PAGE_SIZE, houseId, bathroomId, ...cellQuery }
      : { page, pageSize: PAGE_SIZE, houseId, bathroomId, from, to, ...cellQuery },
    'โหลดประวัติการล้มไม่สำเร็จ'
  )
  const query = new URLSearchParams(
    Object.entries({ houseId, bathroomId, from, to, ...cellQuery })
      .filter(([, v]) => v !== '')
      .map(([k, v]) => [k, String(v)])
  ).toString()
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])
  useOnFall(() => reload())

  const filtered = Boolean(houseId || bathroomId || from || to || cell)

  /** @param {(v: string) => void} set */
  const onFilter =
    (set) => (/** @type {React.ChangeEvent<HTMLInputElement | HTMLSelectElement>} */ e) => {
      set(e.target.value)
      setPage(1)
    }

  function reset() {
    setHouseId('')
    setBathroomId('')
    setFrom('')
    setTo('')
    setCell(null)
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">ประวัติการล้ม</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            เหตุการณ์การล้มทั้งหมดทุกบ้าน พร้อมวันเวลา ห้องน้ำ และภาพ DAPD Heatmap
          </p>
        </div>
        {!badRange && (
          <div className="flex flex-wrap gap-3">
            <a
              href={`/api/fall-events/export?${query}`}
              download
              className="sedap-btn-outline h-11"
              title="ดาวน์โหลดรายการตามตัวกรองนี้"
            >
              <Download className="size-4" /> CSV
            </a>
            <Link
              href={`/admin/falls/report?${query}`}
              className="sedap-btn-outline h-11"
              title="รายงานตามตัวกรองนี้"
            >
              <Printer className="size-4" /> รายงาน / PDF
            </Link>
          </div>
        )}
      </div>

      <div className="sedap-card p-0">
        <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-[12rem_12rem_1fr]">
          <select
            value={houseId}
            onChange={(e) => {
              setHouseId(e.target.value)
              setBathroomId('')
              setPage(1)
            }}
            className="sedap-input"
            aria-label="กรองตามบ้าน"
          >
            <option value="">ทุกบ้าน</option>
            {houses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select
            value={bathroomId}
            onChange={onFilter(setBathroomId)}
            className="sedap-input disabled:bg-subtle"
            aria-label="กรองตามห้องน้ำ"
            disabled={!houseId}
            title={houseId ? undefined : 'เลือกบ้านก่อน'}
          >
            <option value="">ทุกห้องน้ำ</option>
            {bathrooms.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1">
            <label className={DATE_LABEL}>
              <span className="w-11 shrink-0 sm:w-auto">ตั้งแต่</span>
              <input
                type="date"
                value={from}
                onChange={onFilter(setFrom)}
                max={to || undefined}
                className="sedap-input min-w-0 flex-1"
                aria-label="ตั้งแต่วันที่"
              />
            </label>
            <label className={DATE_LABEL}>
              <span className="w-11 shrink-0 sm:w-auto">ถึง</span>
              <input
                type="date"
                value={to}
                onChange={onFilter(setTo)}
                min={from || undefined}
                className="sedap-input min-w-0 flex-1"
                aria-label="ถึงวันที่"
              />
            </label>
            {filtered && (
              <button
                type="button"
                onClick={reset}
                className="sedap-btn-outline h-12"
                title="ล้างตัวกรอง"
              >
                <RotateCcw className="size-4" />
                <span className="xl:sr-only">ล้างตัวกรอง</span>
              </button>
            )}
          </div>
        </div>

        {cell && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 text-sm sm:px-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-danger/10 py-1 pl-3 pr-1 font-medium text-danger-strong">
              <Clock className="size-4" />
              <span>
                เฉพาะ{cellLabel(cell)} <span className="font-normal">(ไม่รวมแจ้งเตือนผิด)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setCell(null)
                  setPage(1)
                }}
                className="grid size-6 place-items-center rounded-full hover:bg-danger/15"
                title="เอาตัวกรองวันและช่วงเวลาออก"
                aria-label="เอาตัวกรองวันและช่วงเวลาออก"
              >
                <X className="size-3.5" />
              </button>
            </span>
          </div>
        )}

        <FallTable
          items={badRange ? [] : data.items}
          loading={loading}
          error={badRange ? 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด' : error}
          emptyText={filtered ? 'ไม่พบเหตุการณ์ที่ตรงกับเงื่อนไข' : 'ยังไม่มีเหตุการณ์การล้ม'}
          newIds={newIds}
        />
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={badRange ? 0 : data.total}
          unit="เหตุการณ์"
          disabled={loading}
          onPage={setPage}
        />
      </div>
    </div>
  )
}
