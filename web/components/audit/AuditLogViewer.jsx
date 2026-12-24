'use client'

// /admin/audit-log: view and filter the log of additions, edits and deletions (WA-17):
// who did it, what kind of action, on what, and when
import { Fragment, useState } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import Pagination from '@/components/Pagination'
import SearchInput from '@/components/SearchInput'
import StatusText from '@/components/StatusText'
import TableStates from '@/components/TableStates'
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
    <div className="hub-sheet">
      <PageHeader
        title="บันทึกการใช้งาน"
        subtitle="ประวัติการเพิ่ม แก้ไข และลบข้อมูล ว่าใครทำ ทำอะไร และเมื่อไร"
        note={
          loading && !data.total
            ? 'กำลังโหลด…'
            : filtered
              ? `พบ ${badRange ? 0 : data.total} รายการ`
              : `${data.total} รายการในระบบ`
        }
      />

      <div className="sedap-card">
        {/* Filters */}
        <div className="hub-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาผู้ดำเนินการ / ชื่อบัญชี บ้าน หรือห้องน้ำ..."
            label="ค้นหาบันทึก"
          />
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
          <div className="contents">
            <label className="hub-date">
              <span>ตั้งแต่</span>
              <input
                type="date"
                value={from}
                onChange={onFilter(setFrom)}
                max={to || undefined}
                className="sedap-input"
                aria-label="ตั้งแต่วันที่"
              />
            </label>
            <label className="hub-date">
              <span>ถึง</span>
              <input
                type="date"
                value={to}
                onChange={onFilter(setTo)}
                min={from || undefined}
                className="sedap-input"
                aria-label="ถึงวันที่"
              />
            </label>
            {filtered && (
              <button type="button" onClick={reset} className="sedap-btn-outline">
                <RotateCcw className="size-4" />
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>

        <div className="card-table">
          <table className="min-w-[860px]">
            <thead>
              <tr>
                <th>วันเวลา</th>
                <th>ผู้ดำเนินการ</th>
                <th>การกระทำ</th>
                <th>ข้อมูล</th>
                <th>รายละเอียด</th>
                <th className="w-12">
                  <span className="sr-only">ดูเพิ่ม</span>
                </th>
              </tr>
            </thead>
            <tbody>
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
                      <tr>
                        <td className="whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                        <td data-label="ผู้ดำเนินการ">
                          <div>
                            <p className="font-semibold text-ink">{actorName}</p>
                            {row.actor ? (
                              <p className="text-[13.5px] text-ink-subtle">{row.actor.fullName}</p>
                            ) : (
                              <p className="text-[13.5px] text-ink-subtle">
                                {actorName === 'seed' ? 'ระบบ (seed)' : 'บัญชีถูกลบแล้ว'}
                              </p>
                            )}
                          </div>
                        </td>
                        <td data-label="การกระทำ">
                          <StatusText tone={act.tone}>{act.label}</StatusText>
                        </td>
                        <td data-label="ข้อมูล">
                          {ENTITY_LABELS[
                            /** @type {keyof typeof ENTITY_LABELS} */ (row.entityType)
                          ] ?? row.entityType}
                        </td>
                        <td data-label="รายละเอียด" className="max-w-sm">
                          <span className="line-clamp-2">
                            {summaryOf(row.entityType, row.details)}
                          </span>
                        </td>
                        <td className="hub-end">
                          <button
                            type="button"
                            onClick={() => setOpen(isOpen ? null : row.id)}
                            aria-expanded={isOpen}
                            aria-controls={`audit-${row.id}`}
                            className="icon-act"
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
                        <tr id={`audit-${row.id}`} className="hub-detail">
                          <td colSpan={6}>
                            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
                              {detailLines(row.details).map((line) => (
                                <Fragment key={line.key}>
                                  <dt className="text-ink-subtle">{line.label}</dt>
                                  <dd
                                    className={`break-all ${line.changed ? 'font-semibold text-accent-strong' : 'text-ink'}`}
                                  >
                                    {line.text}
                                  </dd>
                                </Fragment>
                              ))}
                              <dt className="text-ink-subtle">รหัสอ้างอิง</dt>
                              <dd className="font-mono text-ink-subtle">
                                {row.entityType}#{row.entityId} log#{row.id}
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
