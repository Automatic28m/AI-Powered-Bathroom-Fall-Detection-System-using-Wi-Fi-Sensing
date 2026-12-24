'use client'

// /admin/houses: list (WA-7), add (WA-6), edit (WA-8), details (WA-7)
import { useState } from 'react'
import { Eye, Pencil, Plus } from 'lucide-react'
import Notice, { useNotice } from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Pagination from '@/components/Pagination'
import SearchInput from '@/components/SearchInput'
import TableStates from '@/components/TableStates'
import { formatDate } from '@/lib/format'
import { useDebouncedSearch, useList } from '@/lib/use-list'
import HouseDetailModal from './HouseDetailModal'
import HouseFormModal from './HouseFormModal'

const PAGE_SIZE = 20

/** @typedef {import('@/lib/houses').HouseItem} HouseItem */

export default function HousesManager() {
  const [page, setPage] = useState(1)
  const { query, setQuery, search } = useDebouncedSearch(() => setPage(1))
  const { data, setData, loading, error, reload } = useList(
    '/api/houses',
    { page, pageSize: PAGE_SIZE, q: search },
    'โหลดรายการบ้านไม่สำเร็จ'
  )
  const [notice, flash, closeNotice] = useNotice()
  /** @type {[{ mode: 'create' } | { mode: 'edit', house: HouseItem } | null, Function]} */
  const [form, setForm] = useState(null)
  const [detailId, setDetailId] = useState(/** @type {number | null} */ (null))

  return (
    <div className="hub-sheet">
      <PageHeader
        title="ข้อมูลบ้าน"
        subtitle="เพิ่มบ้าน ดูรายละเอียด และแก้ไขข้อมูล"
        note={
          loading && !data.total
            ? 'กำลังโหลด…'
            : search
              ? `พบ ${data.total} บ้าน`
              : `${data.total} บ้านในระบบ`
        }
      >
        <button
          type="button"
          className="sedap-btn-primary"
          onClick={() => setForm({ mode: 'create' })}
        >
          <Plus className="size-4" /> เพิ่มบ้าน
        </button>
      </PageHeader>

      <Notice notice={notice} onClose={closeNotice} />

      <div className="sedap-card">
        <div className="hub-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อบ้าน / ที่อยู่..."
            label="ค้นหาบ้าน"
          />
        </div>

        <div className="card-table">
          <table className="min-w-[760px]">
            <thead>
              <tr>
                <th>ชื่อบ้าน</th>
                <th>ที่อยู่</th>
                <th>ห้องน้ำ</th>
                <th>ผู้ใช้</th>
                <th>วันที่เพิ่ม</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              <TableStates
                colSpan={6}
                loading={loading}
                error={error}
                empty={data.items.length === 0}
                emptyText={search ? 'ไม่พบบ้านที่ตรงกับคำค้นหา' : 'ยังไม่มีบ้านในระบบ'}
              />
              {data.items.map((/** @type {HouseItem} */ h) => (
                <tr key={h.id}>
                  <td className="font-semibold text-ink">{h.name}</td>
                  <td data-label="ที่อยู่" className="max-w-md">
                    <span className="line-clamp-2">{h.address}</span>
                  </td>
                  <td data-label="ห้องน้ำ" className="text-center text-ink">
                    {h.bathroomCount}
                  </td>
                  <td data-label="ผู้ใช้" className="text-center text-ink">
                    {h.userCount}
                  </td>
                  <td data-label="วันที่เพิ่ม" className="whitespace-nowrap">
                    {formatDate(h.createdAt)}
                  </td>
                  <td>
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailId(h.id)}
                        className="icon-act"
                        aria-label={`ดูรายละเอียด ${h.name}`}
                        title="ดูรายละเอียด"
                      >
                        <Eye className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ mode: 'edit', house: h })}
                        className="icon-act"
                        aria-label={`แก้ไข ${h.name}`}
                        title="แก้ไข"
                      >
                        <Pencil className="size-4" />
                      </button>
                    </div>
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
          unit="บ้าน"
          disabled={loading}
          onPage={setPage}
        />
      </div>

      <HouseFormModal
        state={form}
        onClose={() => setForm(null)}
        onSaved={(house, mode) => {
          if (mode === 'create') {
            flash(`เพิ่มบ้าน ${house.name} แล้ว`)
            reload()
          } else {
            flash(`บันทึกข้อมูลบ้าน ${house.name} แล้ว`)
            setData((d) => ({
              ...d,
              items: d.items.map((h) => (h.id === house.id ? house : h)),
            }))
          }
        }}
      />

      <HouseDetailModal houseId={detailId} onClose={() => setDetailId(null)} />
    </div>
  )
}
