'use client'

// /admin/bathrooms: list + calibration status (WA-10, WA-11), add (WA-9), edit + baseline (WA-12),
// Tx/Rx device status with a 3D view (mock data for now, lib/mock-devices.js)
import { useState } from 'react'
import { Box, Pencil, Plus } from 'lucide-react'
import Notice, { useNotice } from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Pagination from '@/components/Pagination'
import SearchInput from '@/components/SearchInput'
import TableStates from '@/components/TableStates'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import { formatDate } from '@/lib/format'
import { useDebouncedSearch, useList } from '@/lib/use-list'
import BathroomFormModal from './BathroomFormModal'
import CalibrationBadge from './CalibrationBadge'
import { DeviceStatusCell, DeviceSummary } from './DeviceStatus'
import DeviceStatusModal from './DeviceStatusModal'

const PAGE_SIZE = 20

/** @typedef {import('@/lib/bathrooms').BathroomItem} BathroomItem */

export default function BathroomsManager() {
  const [page, setPage] = useState(1)
  const [houseId, setHouseId] = useState('')
  const { query, setQuery, search } = useDebouncedSearch(() => setPage(1))
  const { data, setData, loading, error, reload } = useList(
    '/api/bathrooms',
    { page, pageSize: PAGE_SIZE, houseId, q: search },
    'โหลดรายการห้องน้ำไม่สำเร็จ'
  )
  const { houses, error: housesError } = useHouseOptions()
  const [notice, flash, closeNotice] = useNotice()
  /** @type {[{ mode: 'create' } | { mode: 'edit', bathroom: BathroomItem } | null, Function]} */
  const [form, setForm] = useState(null)
  const [deviceId, setDeviceId] = useState(/** @type {number | null} */ (null))
  /** @type {BathroomItem[]} */
  const items = data.items
  const months = /** @type {any} */ (data).recalibrationMonths ?? 6

  return (
    <div className="hub-sheet">
      <PageHeader
        title="ข้อมูลห้องน้ำ"
        subtitle={`ตัวรับสัญญาณ ไฟล์ baseline และสถานะการปรับเทียบ (ควรปรับเทียบใหม่ทุก ${months} เดือน)`}
        note={
          loading && !data.total
            ? 'กำลังโหลด…'
            : search || houseId
              ? `พบ ${data.total} ห้อง`
              : `${data.total} ห้องในระบบ`
        }
      >
        <button
          type="button"
          className="sedap-btn-primary"
          onClick={() => setForm({ mode: 'create' })}
          disabled={houses.length === 0}
          title={houses.length === 0 ? 'ต้องเพิ่มบ้านก่อน' : undefined}
        >
          <Plus className="size-4" /> เพิ่มห้องน้ำ
        </button>
      </PageHeader>

      <Notice notice={notice} onClose={closeNotice} />
      {housesError && <Notice inline notice={{ message: housesError, tone: 'error' }} />}

      <div className="sedap-card">
        <div className="hub-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อห้อง / Rx MAC / ชื่อบ้าน..."
            label="ค้นหาห้องน้ำ"
          />
          <select
            value={houseId}
            onChange={(e) => {
              setHouseId(e.target.value)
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
          {items.length > 0 && (
            <div className="basis-full">
              <DeviceSummary
                bathroomIds={items.map((b) => b.id)}
                partial={data.total > items.length}
              />
            </div>
          )}
        </div>

        <div className="card-table">
          <table className="min-w-[960px]">
            <thead>
              <tr>
                <th>ห้องน้ำ</th>
                <th>Rx MAC</th>
                <th>สถานะอุปกรณ์</th>
                <th>ปรับเทียบล่าสุด</th>
                <th>การปรับเทียบ</th>
                <th>ผู้ติดตาม</th>
                <th>วันที่เพิ่ม</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              <TableStates
                colSpan={8}
                loading={loading}
                error={error}
                empty={items.length === 0}
                emptyText={search || houseId ? 'ไม่พบห้องน้ำที่ตรงกับเงื่อนไข' : 'ยังไม่มีห้องน้ำในระบบ'}
              />
              {items.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setDeviceId(b.id)}
                      className="text-left font-semibold text-ink hover:text-accent-strong hover:underline"
                    >
                      {b.name}
                    </button>
                    <span className="block text-sm text-ink-subtle">{b.house.name}</span>
                  </td>
                  <td data-label="Rx MAC" className="font-mono text-[13px]">
                    {b.rxMac}
                  </td>
                  <td data-label="สถานะอุปกรณ์">
                    <DeviceStatusCell bathroomId={b.id} />
                  </td>
                  <td data-label="ปรับเทียบล่าสุด">
                    {b.lastCalibratedAt ? formatDate(b.lastCalibratedAt) : '—'}
                  </td>
                  <td data-label="การปรับเทียบ">
                    <CalibrationBadge calibration={b.calibration} showDue />
                  </td>
                  <td data-label="ผู้ติดตาม" className="text-center text-ink">
                    {b.watcherCount}
                  </td>
                  <td data-label="วันที่เพิ่ม" className="whitespace-nowrap">
                    {formatDate(b.createdAt)}
                  </td>
                  <td className="whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setDeviceId(b.id)}
                      className="sedap-btn-outline mr-1.5 h-9 px-3"
                      aria-label={`ดูสถานะอุปกรณ์แบบ 3D ของ ${b.name}`}
                    >
                      <Box className="size-4" /> ดู 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ mode: 'edit', bathroom: b })}
                      className="sedap-btn-outline mr-1.5 h-9 px-3"
                      aria-label={`แก้ไขหรืออัปโหลด baseline ของ ${b.name}`}
                    >
                      <Pencil className="size-4" /> แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          unit="ห้อง"
          disabled={loading}
          onPage={setPage}
        />
      </div>

      <p className="text-sm text-ink-subtle">
        สถานะอุปกรณ์ Tx/Rx เป็นข้อมูลจำลอง ยังไม่ได้เชื่อมกับ gateway จริง กด “ดู 3D” หรือชื่อห้องเพื่อดูรายละเอียด
      </p>

      <DeviceStatusModal
        bathroom={items.find((b) => b.id === deviceId) ?? null}
        bathrooms={items}
        onSelect={setDeviceId}
        onClose={() => setDeviceId(null)}
      />

      <BathroomFormModal
        state={form}
        houses={houses}
        onClose={() => setForm(null)}
        onSaved={(bathroom, message) => {
          flash(message)
          if (form?.mode === 'create') reload()
          else {
            setData((d) => ({
              ...d,
              items: d.items.map((b) => (b.id === bathroom.id ? bathroom : b)),
            }))
          }
        }}
        onError={(message) => flash(message, 'error')}
      />
    </div>
  )
}
