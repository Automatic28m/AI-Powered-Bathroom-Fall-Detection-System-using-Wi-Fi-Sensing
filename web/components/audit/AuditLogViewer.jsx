'use client'

// /admin/audit-log: view and filter the log of additions, edits and deletions (WA-17):
// who did it, what kind of action, on what, and when
import { Fragment, useState } from 'react'
import { ChevronDown, RotateCcw, Search } from 'lucide-react'
import Pagination from '@/components/Pagination'
import TableStates, { TD, TH } from '@/components/TableStates'
import { ACTION_LABELS, ENTITY_LABELS, detailLines, summaryOf } from '@/lib/audit-display'
import { formatDateTime } from '@/lib/format'
import { useDebouncedSearch, useList } from '@/lib/use-list'

const PAGE_SIZE = 25

/**
 * @typedef {object} AuditRow
 * @property {number} id
 * @property {'create' | 'update' | 'delete'} action
 * @property {string} entityType
 * @property {string} entityId
 * @property {Record<string, any>} details
 * @property {string} createdAt
 * @property {{ id: number, username: string, fullName: string } | null} actor
 */

export default function AuditLogViewer() {
  const [page, setPage] = useState(1)
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { query, setQuery, search } = useDebouncedSearch(() => setPage(1))
  const { data, loading, error } = useList(
    '/api/audit-logs',
    { page, pageSize: PAGE_SIZE, action, entityType, q: search, from, to },
    'โหลดบันทึกการใช้งานไม่สำเร็จ'
  )
  const [open, setOpen] = useState(/** @type {number | null} */ (null))

  const filtered = Boolean(action || entityType || search || from || to)
  const badRange = Boolean(from && to && from > to)

  /** @param {(v: string) => void} set */
  const onFilter =
    (set) => (/** @type {React.ChangeEvent<HTMLInputElement | HTMLSelectElement>} */ e) => {
      set(e.target.value)
      setPage(1)
    }

  function reset() {
    setAction('')
    setEntityType('')
    setFrom('')
    setTo('')
    setQuery('')
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#464255] sm:text-[2rem]">
          บันทึกการใช้งานระบบ (Audit Log)
        </h1>
        <p className="mt-1 text-sm text-[#a3a3a3]">
          ประวัติการเพิ่ม แก้ไข และลบข้อมูลทั้งหมด ว่าใครทำ ทำอะไร และเมื่อไร
        </p>
      </div>

      <div className="sedap-card p-0">
        {/* Filters */}
        <div className="grid gap-3 border-b border-[#ebebeb] p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-[1fr_10rem_12rem_auto]">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาผู้ดำเนินการ / ชื่อบัญชี บ้าน หรือห้องน้ำ..."
              className="sedap-input pr-11"
              aria-label="ค้นหาบันทึก"
            />
            <Search className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-[#a3a3a3]" />
          </div>
          <select
            value={action}
            onChange={onFilter(setAction)}
            className="sedap-input"
            aria-label="กรองตามการกระทำ"
          >
            <option value="">ทุกการกระทำ</option>
            {Object.entries(ACTION_LABELS).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={entityType}
            onChange={onFilter(setEntityType)}
            className="sedap-input"
            aria-label="กรองตามประเภทข้อมูล"
          >
            <option value="">ทุกประเภทข้อมูล</option>
            {Object.entries(ENTITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-[#f3f2f7]/60 text-xs font-semibold uppercase text-[#464255]">
              <tr>
                <th className={TH}>วันเวลา</th>
                <th className={TH}>ผู้ดำเนินการ</th>
                <th className={TH}>การกระทำ</th>
                <th className={TH}>ข้อมูล</th>
                <th className={TH}>รายละเอียด</th>
                <th className={`${TH} w-12`}>
                  <span className="sr-only">ดูเพิ่ม</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebebeb]">
              <TableStates
                colSpan={6}
                loading={loading}
                error={badRange ? 'วันเริ่มต้นต้องไม่อยู่หลังวันสิ้นสุด' : error}
                empty={data.items.length === 0}
                emptyText={filtered ? 'ไม่พบบันทึกที่ตรงกับเงื่อนไข' : 'ยังไม่มีบันทึกการใช้งาน'}
              />
              {!badRange &&
                data.items.map((/** @type {AuditRow} */ row) => {
                  const act = ACTION_LABELS[row.action]
                  const isOpen = open === row.id
                  const actorName = row.actor?.username ?? row.details?.actorUsername ?? '—'
                  return (
                    <Fragment key={row.id}>
                      <tr className="hover:bg-[#f3f2f7]/50">
                        <td className={`${TD} whitespace-nowrap text-[#333333]`}>
                          {formatDateTime(row.createdAt)}
                        </td>
                        <td className={TD}>
                          <p className="font-semibold text-[#464255]">{actorName}</p>
                          {row.actor ? (
                            <p className="text-xs text-[#a3a3a3]">{row.actor.fullName}</p>
                          ) : (
                            <p className="text-xs text-[#a3a3a3]">
                              {actorName === 'seed' ? 'ระบบ (seed)' : 'บัญชีถูกลบแล้ว'}
                            </p>
                          )}
                        </td>
                        <td className={TD}>
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${act.className}`}
                          >
                            {act.label}
                          </span>
                        </td>
                        <td className={`${TD} text-[#333333]`}>
                          {ENTITY_LABELS[
                            /** @type {keyof typeof ENTITY_LABELS} */ (row.entityType)
                          ] ?? row.entityType}
                        </td>
                        <td className={`${TD} max-w-xs text-[#333333]`}>
                          <span className="line-clamp-2">
                            {summaryOf(row.entityType, row.details)}
                          </span>
                        </td>
                        <td className={`${TD} text-right`}>
                          <button
                            type="button"
                            onClick={() => setOpen(isOpen ? null : row.id)}
                            aria-expanded={isOpen}
                            aria-controls={`audit-${row.id}`}
                            className="inline-flex size-9 items-center justify-center rounded-[10px] text-[#464255] transition-colors hover:bg-[#f3f2f7]"
                            aria-label={isOpen ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด'}
                            title={isOpen ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด'}
                          >
                            <ChevronDown
                              className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                            />
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr id={`audit-${row.id}`} className="bg-[#f3f2f7]/40">
                          <td colSpan={6} className="px-6 py-4">
                            <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-[10rem_1fr]">
                              {detailLines(row.details).map((line) => (
                                <Fragment key={line.key}>
                                  <dt className="text-[#a3a3a3]">{line.label}</dt>
                                  <dd
                                    className={`break-all ${line.changed ? 'font-semibold text-[#2d9cdb]' : 'text-[#333333]'}`}
                                  >
                                    {line.text}
                                  </dd>
                                </Fragment>
                              ))}
                              <dt className="text-[#a3a3a3]">รหัสอ้างอิง</dt>
                              <dd className="font-mono text-[#a3a3a3]">
                                {row.entityType}#{row.entityId} · log#{row.id}
                              </dd>
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={badRange ? 0 : data.total}
          unit="รายการ"
          disabled={loading}
          onPage={setPage}
        />
      </div>
    </div>
  )
}
