'use client'

// /admin/falls: the full fall history of every house (WA-16) with date and time,
// house, bathroom and the DAPD heatmap. Filters: house, bathroom, Bangkok date range.
import { useEffect, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import Pagination from '@/components/Pagination'
import { apiRequest } from '@/lib/client-api'
import { useList } from '@/lib/use-list'

const PAGE_SIZE = 20

export default function FallHistory() {
  const [page, setPage] = useState(1)
  const [houseId, setHouseId] = useState('')
  const [bathroomId, setBathroomId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { houses } = useHouseOptions()
  const bathrooms = useBathroomOptions(houseId)
  const badRange = Boolean(from && to && from > to)
  const { data, loading, error, reload } = useList(
    '/api/fall-events',
    badRange
      ? { page, pageSize: PAGE_SIZE, houseId, bathroomId }
      : { page, pageSize: PAGE_SIZE, houseId, bathroomId, from, to },
    'โหลดประวัติการล้มไม่สำเร็จ'
  )
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])
  useOnFall(() => reload())

  const filtered = Boolean(houseId || bathroomId || from || to)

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
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#464255] sm:text-[2rem]">ประวัติการล้ม</h1>
        <p className="mt-1 text-sm text-[#a3a3a3]">
          เหตุการณ์การล้มทั้งหมดทุกบ้าน พร้อมวันเวลา ห้องน้ำ และภาพ DAPD Heatmap
        </p>
      </div>

      <div className="sedap-card p-0">
        <div className="grid gap-3 border-b border-[#ebebeb] p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-[12rem_12rem_1fr]">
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
            className="sedap-input disabled:bg-[#f3f2f7]"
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
            <input
              type="date"
              value={from}
              onChange={onFilter(setFrom)}
              max={to || undefined}
              className="sedap-input w-auto flex-1"
              aria-label="ตั้งแต่วันที่"
            />
            <span className="text-sm text-[#a3a3a3]">ถึง</span>
            <input
              type="date"
              value={to}
              onChange={onFilter(setTo)}
              min={from || undefined}
              className="sedap-input w-auto flex-1"
              aria-label="ถึงวันที่"
            />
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

/**
 * Bathrooms of one house for the filter (the API's first 100, by name).
 * @param {string} houseId
 */
function useBathroomOptions(houseId) {
  const [list, setList] = useState(/** @type {{ id: number, name: string }[]} */ ([]))
  useEffect(() => {
    setList([])
    if (!houseId) return undefined
    let cancelled = false
    apiRequest(`/api/bathrooms?houseId=${houseId}&pageSize=100`).then((res) => {
      if (cancelled || !res.ok) return
      setList(
        res.data.items
          .map((/** @type {any} */ b) => ({ id: b.id, name: b.name }))
          .sort((/** @type {any} */ a, /** @type {any} */ b) => a.name.localeCompare(b.name, 'th'))
      )
    })
    return () => {
      cancelled = true
    }
  }, [houseId])
  return list
}
