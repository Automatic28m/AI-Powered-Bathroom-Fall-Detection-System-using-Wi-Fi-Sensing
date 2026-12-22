'use client'

// /home/profile: the user edits their own name, phone, email and address, and changes
// their password. The username can't change. On a phone this is also where you log out.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, LogOut, UserRound } from 'lucide-react'
import Field from '@/components/Field'
import Notice, { FormError, useNotice } from '@/components/Notice'
import { apiRequest, fieldErrorsOf } from '@/lib/client-api'
import { useSignOut } from '@/lib/use-sign-out'

/** @typedef {{ username: string, fullName: string, phone: string, email: string, address: string | null }} Profile */

export default function ProfileSettings() {
  const [profile, setProfile] = useState(/** @type {Profile | null} */ (null))
  const [error, setError] = useState('')
  const [notice, flash, closeNotice] = useNotice()
  const { signOut, signingOut } = useSignOut()

  useEffect(() => {
    let cancelled = false
    apiRequest('/api/me/profile').then((res) => {
      if (cancelled) return
      if (res.ok) setProfile(res.data)
      else setError(res.error.message)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">บัญชีของฉัน</h1>
        <p className="mt-1 text-sm text-ink-subtle">แก้ไขข้อมูลส่วนตัวและเปลี่ยนรหัสผ่าน</p>
      </div>

      <Notice notice={notice} onClose={closeNotice} />
      <FormError message={error} />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section className="sedap-card">
          <h2 className="mb-5 flex items-center gap-2 font-brand text-base font-bold text-ink">
            <UserRound className="size-[18px] text-ink-subtle" />
            ข้อมูลส่วนตัว
          </h2>
          {profile ? (
            <ProfileForm
              profile={profile}
              onSaved={(saved) => {
                setProfile(saved)
                flash('บันทึกข้อมูลแล้ว')
              }}
            />
          ) : (
            !error && <div className="h-80 animate-pulse rounded-2xl bg-subtle" />
          )}
        </section>

        <section className="sedap-card">
          <h2 className="mb-5 flex items-center gap-2 font-brand text-base font-bold text-ink">
            <KeyRound className="size-[18px] text-ink-subtle" />
            เปลี่ยนรหัสผ่าน
          </h2>
          <PasswordForm
            username={profile?.username ?? ''}
            onSaved={() => flash('เปลี่ยนรหัสผ่านแล้ว อุปกรณ์อื่นถูกออกจากระบบ')}
          />
        </section>
      </div>

      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="sedap-btn-outline h-12 w-full text-danger-strong lg:hidden"
      >
        <LogOut className="size-4" />
        {signingOut ? 'กำลังออกจากระบบ…' : 'ออกจากระบบ'}
      </button>
    </div>
  )
}

/** @param {{ profile: Profile, onSaved: (profile: Profile) => void }} props */
function ProfileForm({ profile, onSaved }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState('')
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}))

  /** @param {React.FormEvent<HTMLFormElement>} event */
  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setFormError('')
    setErrors({})
    const res = await apiRequest('/api/me/profile', {
      method: 'PATCH',
      body: Object.fromEntries(form),
    })
    setPending(false)
    if (res.ok) {
      onSaved(res.data)
      router.refresh() // the name in the menu comes from the server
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
      <Field id="pf-username" label="ชื่อผู้ใช้" hint="เปลี่ยนไม่ได้ ใช้เข้าสู่ระบบ">
        <input
          id="pf-username"
          value={profile.username}
          readOnly
          className="sedap-input bg-subtle text-ink-subtle"
        />
      </Field>
      <Field id="pf-fullName" label="ชื่อ-นามสกุล" error={errors.fullName}>
        <input
          id="pf-fullName"
          name="fullName"
          defaultValue={profile.fullName}
          autoComplete="name"
          className="sedap-input"
          aria-invalid={Boolean(errors.fullName)}
        />
      </Field>
      <Field id="pf-phone" label="เบอร์โทรศัพท์" error={errors.phone}>
        <input
          id="pf-phone"
          name="phone"
          type="tel"
          defaultValue={profile.phone}
          autoComplete="tel"
          className="sedap-input"
          aria-invalid={Boolean(errors.phone)}
        />
      </Field>
      <Field
        id="pf-email"
        label="อีเมล"
        error={errors.email}
        hint="ใช้รับอีเมลแจ้งเตือนการล้มและเข้าสู่ระบบ กรุณาตรวจให้ถูกต้อง"
      >
        <input
          id="pf-email"
          name="email"
          type="email"
          defaultValue={profile.email}
          autoComplete="email"
          className="sedap-input"
          aria-invalid={Boolean(errors.email)}
        />
      </Field>
      <Field id="pf-address" label="ที่อยู่" error={errors.address}>
        <textarea
          id="pf-address"
          name="address"
          rows={2}
          defaultValue={profile.address ?? ''}
          autoComplete="street-address"
          className="sedap-input h-auto py-3"
          aria-invalid={Boolean(errors.address)}
        />
      </Field>
      <button type="submit" className="sedap-btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? 'กำลังบันทึก…' : 'บันทึกข้อมูล'}
      </button>
    </form>
  )
}

const PASSWORD_FIELDS = [
  { name: 'currentPassword', label: 'รหัสผ่านปัจจุบัน', autoComplete: 'current-password' },
  {
    name: 'newPassword',
    label: 'รหัสผ่านใหม่',
    autoComplete: 'new-password',
    hint: 'อย่างน้อย 8 ตัวอักษร',
  },
  { name: 'confirm', label: 'ยืนยันรหัสผ่านใหม่', autoComplete: 'new-password' },
]

/** @param {{ username: string, onSaved: () => void }} props */
function PasswordForm({ username, onSaved }) {
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState('')
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}))
  const [show, setShow] = useState(false)

  /** @param {React.FormEvent<HTMLFormElement>} event */
  async function submit(event) {
    event.preventDefault()
    const formEl = event.currentTarget
    const { currentPassword, newPassword, confirm } = Object.fromEntries(new FormData(formEl))
    setFormError('')
    setErrors({})
    if (newPassword !== confirm) {
      setErrors({ confirm: 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน' })
      return
    }
    setPending(true)
    const res = await apiRequest('/api/me/password', {
      method: 'PUT',
      body: { currentPassword, newPassword },
    })
    setPending(false)
    if (res.ok) {
      formEl.reset()
      onSaved()
      return
    }
    const fields = fieldErrorsOf(res.error)
    if (Object.keys(fields).length > 0) setErrors(fields)
    else if (res.error.code === 'WRONG_PASSWORD') setErrors({ currentPassword: res.error.message })
    else setFormError(res.error.message)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormError message={formError} />
      {/* Hidden, so a password manager saves the new password under the right account */}
      <input type="text" autoComplete="username" value={username} readOnly hidden />
      {PASSWORD_FIELDS.map(({ name, label, autoComplete, hint }) => (
        <Field key={name} id={`pw-${name}`} label={label} hint={hint} error={errors[name]}>
          <input
            id={`pw-${name}`}
            name={name}
            type={show ? 'text' : 'password'}
            autoComplete={autoComplete}
            className="sedap-input"
            aria-invalid={Boolean(errors[name])}
          />
        </Field>
      ))}
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-ink-muted">
        <input
          type="checkbox"
          checked={show}
          onChange={(e) => setShow(e.target.checked)}
          className="size-5 accent-accent"
        />
        แสดงรหัสผ่าน
      </label>
      <button type="submit" className="sedap-btn-primary w-full sm:w-auto" disabled={pending}>
        {pending ? 'กำลังเปลี่ยน…' : 'เปลี่ยนรหัสผ่าน'}
      </button>
    </form>
  )
}
