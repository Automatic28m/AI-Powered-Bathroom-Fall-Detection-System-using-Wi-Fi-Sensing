'use client'

// An admin corrects a user's details, or sets a new password for a user who forgot theirs
import { useState } from 'react'
import { Check, Copy, Dices } from 'lucide-react'
import Field from '@/components/Field'
import Modal from '@/components/Modal'
import { FormError } from '@/components/Notice'
import { apiRequest, fieldErrorsOf } from '@/lib/client-api'

/** @typedef {import('@/lib/accounts').AccountItem} AccountItem */

const FIELDS = [
  { name: 'fullName', label: 'ชื่อ-นามสกุล', type: 'text' },
  { name: 'phone', label: 'เบอร์โทรศัพท์', type: 'tel' },
  {
    name: 'email',
    label: 'อีเมลติดต่อ',
    type: 'email',
    hint: 'อีเมลแจ้งเตือนการล้มจะส่งไปที่นี่ และใช้เข้าสู่ระบบได้',
  },
]

/**
 * @param {{
 *   account: AccountItem | null,
 *   onClose: () => void,
 *   onSaved: (account: AccountItem) => void,
 * }} props
 */
export function AccountEditModal({ account, onClose, onSaved }) {
  return (
    <Modal open={account !== null} title="แก้ไขข้อมูลบัญชี" onClose={onClose}>
      {account && (
        <EditForm key={account.id} account={account} onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  )
}

/** @param {{ account: AccountItem, onClose: () => void, onSaved: (a: AccountItem) => void }} props */
function EditForm({ account, onClose, onSaved }) {
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState('')
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}))

  /** @param {React.FormEvent<HTMLFormElement>} event */
  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setFormError('')
    setErrors({})
    const res = await apiRequest(`/api/accounts/${account.id}`, { method: 'PATCH', body })
    setPending(false)
    if (res.ok) {
      onSaved(res.data)
      onClose()
      return
    }
    const fields = fieldErrorsOf(res.error)
    if (Object.keys(fields).length > 0) setErrors(fields)
    else if (res.error.code === 'CONFLICT') setErrors({ email: 'อีเมลนี้ถูกใช้แล้ว' })
    else setFormError(res.error.message)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={formError} />
      <p className="text-sm text-ink-subtle">
        บัญชี <b className="text-ink">{account.username}</b> (เปลี่ยนชื่อผู้ใช้ไม่ได้)
      </p>
      {FIELDS.map(({ name, label, type, hint }) => (
        <Field key={name} id={`ed-${name}`} label={label} hint={hint} error={errors[name]}>
          <input
            id={`ed-${name}`}
            name={name}
            type={type}
            defaultValue={account[/** @type {'fullName'} */ (name)]}
            autoComplete="off"
            className="sedap-input"
            aria-invalid={Boolean(errors[name])}
          />
        </Field>
      ))}
      <Field id="ed-address" label="ที่อยู่" error={errors.address}>
        <textarea
          id="ed-address"
          name="address"
          rows={2}
          defaultValue={account.address ?? ''}
          className="sedap-input h-auto py-3"
          aria-invalid={Boolean(errors.address)}
        />
      </Field>
      <Buttons onClose={onClose} pending={pending} label="บันทึก" />
    </form>
  )
}

/** @param {{ account: AccountItem | null, onClose: () => void }} props */
export function ResetPasswordModal({ account, onClose }) {
  return (
    <Modal open={account !== null} title="ตั้งรหัสผ่านใหม่" onClose={onClose} maxWidth="max-w-md">
      {account && <ResetForm key={account.id} account={account} onClose={onClose} />}
    </Modal>
  )
}

// 32 characters, so every one is equally likely. No 0, 1, l or o: the password is
// often read out over the phone.
const CHARS = 'abcdefghijkmnpqrstuvwxyz23456789'
const randomPassword = () =>
  [...crypto.getRandomValues(new Uint8Array(12))].map((n) => CHARS[n % CHARS.length]).join('')

/** @param {{ account: AccountItem, onClose: () => void }} props */
function ResetForm({ account, onClose }) {
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  /** @param {React.FormEvent} event */
  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    const res = await apiRequest(`/api/accounts/${account.id}/password`, {
      method: 'PUT',
      body: { newPassword: password },
    })
    setPending(false)
    if (res.ok) setDone(true)
    else setError(fieldErrorsOf(res.error).newPassword ?? res.error.message)
  }

  function copy() {
    navigator.clipboard?.writeText(password).then(
      () => setCopied(true),
      () => {}
    )
  }

  if (done) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          ตั้งรหัสผ่านใหม่ให้ <b>{account.username}</b> แล้ว และออกจากระบบทุกอุปกรณ์แล้ว กรุณาส่งรหัสนี้ให้ผู้ใช้
          เพราะเมื่อปิดหน้าต่างแล้วจะดูอีกไม่ได้
        </p>
        <div className="flex items-center gap-2 rounded-2xl bg-subtle p-3">
          <code className="min-w-0 flex-1 break-all text-lg font-semibold text-ink">
            {password}
          </code>
          <button type="button" className="sedap-btn-outline h-10 shrink-0 px-3" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
          </button>
        </div>
        <p className="text-xs text-ink-subtle">
          แนะนำให้ผู้ใช้เปลี่ยนรหัสเองอีกครั้งที่หน้า &ldquo;บัญชีของฉัน&rdquo;
        </p>
        <div className="flex justify-end">
          <button type="button" className="sedap-btn-primary h-11" onClick={onClose}>
            เสร็จสิ้น
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-ink-muted">
        ตั้งรหัสผ่านใหม่ให้ <b>{account.username}</b> ({account.fullName}) ผู้ใช้จะถูกออกจากระบบทุกอุปกรณ์
      </p>
      <Field id="rp-password" label="รหัสผ่านใหม่" hint="อย่างน้อย 8 ตัวอักษร" error={error}>
        <div className="flex gap-2">
          <input
            id="rp-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="sedap-input min-w-0 flex-1"
            aria-invalid={Boolean(error)}
          />
          <button
            type="button"
            onClick={() => setPassword(randomPassword())}
            className="sedap-btn-outline h-12 shrink-0 px-4"
          >
            <Dices className="size-4" /> สุ่ม
          </button>
        </div>
      </Field>
      <Buttons onClose={onClose} pending={pending} label="ตั้งรหัสผ่าน" />
    </form>
  )
}

/** @param {{ onClose: () => void, pending: boolean, label: string }} props */
function Buttons({ onClose, pending, label }) {
  return (
    <div className="flex justify-end gap-3 pt-2">
      <button type="button" className="sedap-btn-outline" onClick={onClose} disabled={pending}>
        ยกเลิก
      </button>
      <button type="submit" className="sedap-btn-primary h-11" disabled={pending}>
        {pending ? 'กำลังบันทึก…' : label}
      </button>
    </div>
  )
}
