'use client'

// /admin/accounts: list (WA-4), add admin/user (WA-1, WA-3), on/off (WA-5), delete admin (WA-2),
// edit a user's details and reset their password
import { useCallback, useEffect, useRef, useState } from 'react'
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
import ConfirmDialog from '@/components/ConfirmDialog'
import Notice, { useNotice } from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import Pagination from '@/components/Pagination'
import SearchInput from '@/components/SearchInput'
import StatusText from '@/components/StatusText'
import Switch from '@/components/Switch'
import TableStates from '@/components/TableStates'
import { formatDate } from '@/lib/format'
import { AccountEditModal, ResetPasswordModal } from './AccountEditModal'
import AccountFormModal from './AccountFormModal'

const PAGE_SIZE = 20
/**
 * @typedef {import('@/lib/accounts').AccountItem} AccountItem
 * @typedef {{ kind: 'delete' | 'disable', account: AccountItem } | null} PendingAction
 */

/** @param {{ currentUserId: number }} props */
export default function AccountsManager({ currentUserId }) {
  const [role, setRole] = useState('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  /** @type {[{ items: AccountItem[], total: number }, Function]} */
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  /** @type {['admin' | 'user' | null, Function]} */
  const [formRole, setFormRole] = useState(null)
  /** @type {[PendingAction, Function]} */
  const [pendingAction, setPendingAction] = useState(null)
  const [editing, setEditing] = useState(/** @type {AccountItem | null} */ (null))
  const [resetting, setResetting] = useState(/** @type {AccountItem | null} */ (null))
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [toggling, setToggling] = useState(/** @type {number | null} */ (null))
  const [notice, flash, closeNotice] = useNotice()

  // Wait for typing to pause before searching
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  // Only the newest request may update the table, so a slow older search can't overwrite it
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setLoadError('')
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (role) params.set('role', role)
    if (search) params.set('q', search)
    try {
      const res = await fetch(`/api/accounts?${params}`, { cache: 'no-store' })
      const body = res.ok ? await res.json() : null
      if (id !== requestId.current) return
      if (body) setData(body)
      else setLoadError('โหลดรายชื่อบัญชีไม่สำเร็จ')
    } catch {
      if (id === requestId.current) setLoadError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [page, role, search])

  useEffect(() => {
    load()
  }, [load])

  /**
   * @param {AccountItem} account
   * @param {boolean} isActive
   * @returns {Promise<string>} an error message, or '' on success
   */
  async function setActive(account, isActive) {
    setToggling(account.id)
    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      })
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: {} }))
        return error?.message ?? 'บันทึกไม่สำเร็จ'
      }
      const updated = await res.json()
      setData((d) => ({ ...d, items: d.items.map((a) => (a.id === updated.id ? updated : a)) }))
      flash(isActive ? `เปิดใช้งานบัญชี ${account.username} แล้ว` : `ปิดใช้งานบัญชี ${account.username} แล้ว`)
      return ''
    } catch {
      return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่'
    } finally {
      setToggling(null)
    }
  }

  /** Turning on needs no confirmation, so show its error as a notice. @param {AccountItem} account */
  async function turnOn(account) {
    const error = await setActive(account, true)
    if (error) flash(error, 'error')
  }

  async function confirmAction() {
    if (!pendingAction) return
    const { kind, account } = pendingAction
    setActionBusy(true)
    setActionError('')
    let error = ''
    if (kind === 'disable') {
      error = await setActive(account, false)
    } else {
      try {
        const res = await fetch(`/api/accounts/${account.id}`, { method: 'DELETE' })
        if (res.ok) {
          flash(`ลบบัญชี ${account.username} แล้ว`)
          await load()
        } else {
          const body = await res.json().catch(() => ({ error: {} }))
          error = body.error?.message ?? 'ลบไม่สำเร็จ'
        }
      } catch {
        error = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่'
      }
    }
    setActionBusy(false)
    if (error) setActionError(error)
    else setPendingAction(null)
  }

  const filtered = Boolean(role || search)

  return (
    <div className="hub-sheet">
      <PageHeader
        title="บัญชีผู้ใช้งาน"
        subtitle="เพิ่มบัญชี แก้ไขข้อมูล ตั้งรหัสผ่านใหม่ และเปิดหรือปิดการใช้งาน"
        note={
          loading && !data.total
            ? 'กำลังโหลด…'
            : filtered
              ? `พบ ${data.total} บัญชี`
              : `${data.total} บัญชีในระบบ`
        }
      >
        <button type="button" className="sedap-btn-primary" onClick={() => setFormRole('admin')}>
          <Plus className="size-4" /> เพิ่มบัญชีผู้ดูแลระบบ
        </button>
        <button type="button" className="sedap-btn-outline" onClick={() => setFormRole('user')}>
          <Plus className="size-4" /> เพิ่มบัญชีผู้ใช้งาน
        </button>
      </PageHeader>

      <Notice notice={notice} onClose={closeNotice} />

      <div className="sedap-card">
        {/* Filters */}
        <div className="hub-filters">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อผู้ใช้ / ชื่อ / อีเมล..."
            label="ค้นหาบัญชี"
          />
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              setPage(1)
            }}
            className="sedap-input"
            aria-label="กรองตามบทบาท"
          >
            <option value="">ทุกบทบาท</option>
            <option value="admin">ผู้ดูแลระบบ</option>
            <option value="user">ผู้ใช้งาน</option>
          </select>
        </div>

        {/* Table */}
        <div className="card-table">
          <table className="min-w-[880px]">
            <thead>
              <tr>
                <th>บัญชี</th>
                <th>อีเมล</th>
                <th>บทบาท</th>
                <th>บ้านที่ผูก</th>
                <th>ห้องที่ติดตาม</th>
                <th>วันที่เพิ่ม</th>
                <th>เปิดใช้งาน</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              <TableStates
                colSpan={8}
                loading={loading}
                error={loadError}
                empty={data.items.length === 0}
                emptyText="ไม่พบบัญชีที่ตรงกับเงื่อนไข"
              />
              {data.items.map((a) => {
                const isSelf = a.id === currentUserId
                return (
                  <tr key={a.id}>
                    <td>
                      <span className="flex items-center gap-3 leading-snug">
                        <span className="hub-initial">{a.username.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0">
                          <b className="block font-semibold text-ink">
                            {a.username}
                            {isSelf && (
                              <span className="ml-1.5 font-normal text-ink-subtle">(คุณ)</span>
                            )}
                          </b>
                          <span className="block text-[13.5px] text-ink-subtle">{a.fullName}</span>
                        </span>
                      </span>
                    </td>
                    <td data-label="อีเมล" className="break-all">
                      {a.email}
                    </td>
                    <td
                      data-label="บทบาท"
                      className={`whitespace-nowrap ${a.role === 'admin' ? 'text-accent-strong' : 'text-ink-subtle'}`}
                    >
                      {a.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ผู้ใช้งาน'}
                    </td>
                    <td data-label="บ้านที่ผูก">{a.role === 'user' ? (a.house?.name ?? '—') : '—'}</td>
                    <td data-label="ห้องที่ติดตาม">{a.role === 'user' ? a.watchedCount : '—'}</td>
                    <td data-label="วันที่เพิ่ม" className="whitespace-nowrap">
                      {formatDate(a.createdAt)}
                    </td>
                    <td data-label="เปิดใช้งาน">
                      {a.role === 'user' ? (
                        <Switch
                          on={a.isActive}
                          label={`${a.isActive ? 'ปิด' : 'เปิด'}การใช้งานบัญชี ${a.username}`}
                          disabled={toggling === a.id}
                          onClick={() => {
                            if (!a.isActive) return void turnOn(a)
                            setActionError('')
                            setPendingAction({ kind: 'disable', account: a })
                          }}
                        />
                      ) : (
                        <StatusText tone="ok">เปิดอยู่เสมอ</StatusText>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {a.role === 'user' && (
                        <span className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditing(a)}
                            className="icon-act"
                            aria-label={`แก้ไขข้อมูล ${a.username}`}
                            title="แก้ไขข้อมูล"
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetting(a)}
                            className="icon-act"
                            aria-label={`ตั้งรหัสผ่านใหม่ให้ ${a.username}`}
                            title="ตั้งรหัสผ่านใหม่"
                          >
                            <KeyRound className="size-4" />
                          </button>
                        </span>
                      )}
                      {/* WA-2: only other admins can be deleted. No button on your own row. */}
                      {a.role === 'admin' && !isSelf && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('')
                            setPendingAction({ kind: 'delete', account: a })
                          }}
                          className="icon-act text-danger-strong"
                          aria-label={`ลบบัญชี ${a.username}`}
                          title="ลบบัญชี"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={data.total}
          unit="บัญชี"
          disabled={loading}
          onPage={setPage}
        />
      </div>

      <AccountFormModal
        role={formRole}
        onClose={() => setFormRole(null)}
        onCreated={(account) => {
          flash(`เพิ่มบัญชี ${account.username} แล้ว`)
          load()
        }}
      />

      <AccountEditModal
        account={editing}
        onClose={() => setEditing(null)}
        onSaved={(saved) => {
          setData((d) => ({ ...d, items: d.items.map((a) => (a.id === saved.id ? saved : a)) }))
          flash(`บันทึกข้อมูลบัญชี ${saved.username} แล้ว`)
        }}
      />
      <ResetPasswordModal account={resetting} onClose={() => setResetting(null)} />

      <ConfirmDialog
        open={pendingAction !== null}
        title={pendingAction?.kind === 'delete' ? 'ลบบัญชีผู้ดูแลระบบ' : 'ปิดการใช้งานบัญชี'}
        message={
          pendingAction?.kind === 'delete' ? (
            <>
              ต้องการลบบัญชี <b>{pendingAction.account.username}</b> ใช่หรือไม่?
              <br />
              ประวัติการใช้งานของบัญชีนี้จะยังอยู่ในบันทึกการใช้งาน
            </>
          ) : (
            <>
              ต้องการปิดการใช้งานบัญชี <b>{pendingAction?.account.username}</b> ใช่หรือไม่?
              <br />
              ผู้ใช้จะถูกออกจากระบบทันที และเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง
            </>
          )
        }
        confirmLabel={pendingAction?.kind === 'delete' ? 'ลบบัญชี' : 'ปิดการใช้งาน'}
        destructive
        pending={actionBusy}
        error={actionError}
        onConfirm={confirmAction}
        onClose={() => setPendingAction(null)}
      />
    </div>
  )
}
