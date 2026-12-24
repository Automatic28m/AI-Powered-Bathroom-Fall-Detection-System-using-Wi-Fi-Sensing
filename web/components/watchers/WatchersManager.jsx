'use client'

// /admin/watchers: link users to a house (WA-13), choose watched bathrooms (WA-14),
// change or remove a pairing (WA-15)
import { useState } from 'react'
import { BellOff, BellRing, Link2, Pencil, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import Notice, { useNotice } from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Pagination from '@/components/Pagination'
import SearchInput from '@/components/SearchInput'
import StatusText from '@/components/StatusText'
import TableStates from '@/components/TableStates'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import { apiRequest } from '@/lib/client-api'
import { useDebouncedSearch, useList } from '@/lib/use-list'
import WatcherFormModal from './WatcherFormModal'

const PAGE_SIZE = 20

/**
 * @typedef {object} WatcherItem
 * @property {number} id
 * @property {string} username
 * @property {string} fullName
 * @property {boolean} isActive
 * @property {{ id: number, name: string } | null} house
 * @property {{ bathroom: { id: number, name: string }, alertsEnabled: boolean }[]} watches
 */

export default function WatchersManager() {
  const [page, setPage] = useState(1)
  const [houseId, setHouseId] = useState('')
  const { query, setQuery, search } = useDebouncedSearch(() => setPage(1))
  const { data, setData, loading, error, reload } = useList(
    '/api/watchers',
    { page, pageSize: PAGE_SIZE, houseId, q: search },
    'โหลดรายการผู้ติดตามไม่สำเร็จ'
  )
  const { houses } = useHouseOptions()
  const [notice, flash, closeNotice] = useNotice()
  /** @type {[{ account: WatcherItem | null } | null, Function]} */
  const [form, setForm] = useState(null)
  /** @type {[{ account: WatcherItem, bathroom: { id: number, name: string } } | null, Function]} */
  const [removing, setRemoving] = useState(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState('')

  /** @param {WatcherItem} updated */
  function replaceRow(updated) {
    setData((d) => ({ ...d, items: d.items.map((a) => (a.id === updated.id ? updated : a)) }))
  }

  async function confirmRemove() {
    if (!removing) return
    const { account, bathroom } = removing
    setRemoveBusy(true)
    setRemoveError('')
    const params = new URLSearchParams({
      accountId: String(account.id),
      bathroomId: String(bathroom.id),
    })
    const res = await apiRequest(`/api/watchers?${params}`, { method: 'DELETE' })
    setRemoveBusy(false)
    if (!res.ok) return setRemoveError(res.error.message)
    replaceRow({
      ...account,
      watches: account.watches.filter((w) => w.bathroom.id !== bathroom.id),
    })
    flash(`เลิกจับคู่ ${account.username} กับ ${bathroom.name} แล้ว`)
    setRemoving(null)
  }

  return (
    <div className="hub-sheet">
      <PageHeader
        title="ผู้ติดตามห้องน้ำ"
        subtitle="ผูกผู้ใช้งานกับบ้าน และเลือกห้องน้ำที่ติดตาม"
        note={
          loading && !data.total
            ? 'กำลังโหลด…'
            : search || houseId
              ? `พบ ${data.total} คน`
              : `${data.total} ผู้ใช้งานในระบบ`
        }
      >
        <button
          type="button"
          className="sedap-btn-primary"
          onClick={() => setForm({ account: null })}
        >
          <Link2 className="size-4" /> จับคู่ผู้ใช้งานกับห้องน้ำ
        </button>
      </PageHeader>

      <Notice notice={notice} onClose={closeNotice} />

      <div className="sedap-card">
        <div className="hub-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อผู้ใช้ / ชื่อ-นามสกุล..."
            label="ค้นหาผู้ใช้งาน"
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
        </div>

        <div className="card-table">
          <table className="min-w-[820px]">
            <thead>
              <tr>
                <th>ผู้ใช้งาน</th>
                <th>บ้าน</th>
                <th>ห้องน้ำที่ติดตาม</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              <TableStates
                colSpan={4}
                loading={loading}
                error={error}
                empty={data.items.length === 0}
                emptyText={search || houseId ? 'ไม่พบผู้ใช้งานที่ตรงกับเงื่อนไข' : 'ยังไม่มีบัญชีผู้ใช้งาน'}
              />
              {data.items.map((/** @type {WatcherItem} */ a) => (
                <tr key={a.id}>
                  <td>
                    <span className="flex items-center gap-3 leading-snug">
                      <span className="hub-initial">{a.username.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0">
                        <b className="block font-semibold text-ink">{a.username}</b>
                        <span className="block text-[13.5px] text-ink-subtle">{a.fullName}</span>
                        {!a.isActive && <StatusText tone="off">ปิดใช้งาน</StatusText>}
                      </span>
                    </span>
                  </td>
                  <td data-label="บ้าน">
                    {a.house?.name ?? <span className="text-ink-subtle">ยังไม่ผูกบ้าน</span>}
                  </td>
                  <td>
                    {a.watches.length === 0 ? (
                      <span className="text-ink-subtle">ยังไม่ได้ติดตามห้องน้ำ</span>
                    ) : (
                      <ul className="space-y-1">
                        {a.watches.map((w) => (
                          <li
                            key={w.bathroom.id}
                            className="flex items-center gap-3 rounded-xl bg-subtle py-0.5 pl-3 pr-0.5"
                          >
                            <span className="min-w-0 flex-1 text-ink">{w.bathroom.name}</span>
                            <span
                              className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] ${
                                w.alertsEnabled ? 'text-primary-strong' : 'text-ink-subtle'
                              }`}
                            >
                              {w.alertsEnabled ? (
                                <BellRing className="size-4" />
                              ) : (
                                <BellOff className="size-4" />
                              )}
                              {w.alertsEnabled ? 'แจ้งเตือน' : 'ปิดแจ้งเตือน'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setRemoveError('')
                                setRemoving({ account: a, bathroom: w.bathroom })
                              }}
                              className="inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] text-danger-strong transition-colors hover:bg-danger/15"
                              aria-label={`เลิกจับคู่ ${a.username} กับ ${w.bathroom.name}`}
                              title="ลบการจับคู่"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => setForm({ account: a })}
                      className="sedap-btn-outline h-10 px-3"
                      aria-label={`แก้ไขการจับคู่ของ ${a.username}`}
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
          unit="ผู้ใช้งาน"
          disabled={loading}
          onPage={setPage}
        />
      </div>

      <WatcherFormModal
        state={form}
        onClose={() => setForm(null)}
        onSaved={(updated) => {
          flash(`บันทึกการจับคู่ของ ${updated.username} แล้ว`)
          // A changed house can move the row out of the current filter, so reload
          if (houseId) reload()
          else replaceRow(updated)
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        title="ลบการจับคู่"
        message={
          <>
            ต้องการเลิกให้ <b>{removing?.account.username}</b> ติดตาม <b>{removing?.bathroom.name}</b>{' '}
            ใช่หรือไม่?
            <br />
            ผู้ใช้จะไม่ได้รับการแจ้งเตือนจากห้องนี้อีก
          </>
        }
        confirmLabel="ลบการจับคู่"
        destructive
        pending={removeBusy}
        error={removeError}
        onConfirm={confirmRemove}
        onClose={() => setRemoving(null)}
      />
    </div>
  )
}
