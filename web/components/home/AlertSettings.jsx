'use client'

// /home/alerts (WU-3, WU-4, Wireframes.md §8): each bathroom the user watches with
// one switch for email alerts. The switch saves at once (PATCH /api/me/watchers/:id)
// and goes back if saving fails. Below it, the alarm sound of this device.
import { useState } from 'react'
import { Mail, ShowerHead } from 'lucide-react'
import SoundSettings from '@/components/home/SoundSettings'
import Switch from '@/components/Switch'
import Notice, { useNotice } from '@/components/Notice'
import { apiRequest } from '@/lib/client-api'
import { useMyHouse } from '@/lib/use-my-house'

export default function AlertSettings() {
  const { data: me, setData, error } = useMyHouse()
  const [notice, flash, closeNotice] = useNotice()
  const [saving, setSaving] = useState(/** @type {Set<number>} */ (new Set()))

  /** @param {number} bathroomId @param {boolean} on */
  function setLocal(bathroomId, on) {
    setData(
      (d) =>
        d && {
          ...d,
          watches: d.watches.map((w) =>
            w.bathroom.id === bathroomId ? { ...w, alertsEnabled: on } : w
          ),
        }
    )
  }

  /** @param {{ alertsEnabled: boolean, bathroom: { id: number, name: string } }} w */
  async function toggle(w) {
    const id = w.bathroom.id
    const next = !w.alertsEnabled
    setLocal(id, next)
    setSaving((s) => new Set(s).add(id))
    const res = await apiRequest(`/api/me/watchers/${id}`, {
      method: 'PATCH',
      body: { alertsEnabled: next },
    })
    setSaving((s) => {
      const copy = new Set(s)
      copy.delete(id)
      return copy
    })
    if (res.ok) {
      flash(`${next ? 'เปิด' : 'ปิด'}การแจ้งเตือนของ ${w.bathroom.name} แล้ว`)
    } else {
      setLocal(id, !next)
      flash(res.error.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">ตั้งค่าการแจ้งเตือน</h1>
        <p className="mt-1 text-sm text-ink-subtle">
          เลือกห้องน้ำที่ต้องการรับอีเมล และตั้งเสียงเตือนของอุปกรณ์นี้
        </p>
      </div>

      <Notice notice={notice} onClose={closeNotice} />
      {error && (
        <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
          {error}
        </p>
      )}

      <section className="sedap-card p-0">
        <h2 className="flex items-center gap-2 px-5 pt-5 font-brand text-base font-bold text-ink sm:px-6">
          <Mail className="size-[18px] text-ink-subtle" />
          อีเมลแจ้งเตือนรายห้อง
        </h2>
        <ul className="divide-y divide-line">
          {!me &&
            !error &&
            [0, 1, 2].map((i) => (
              <li
                key={i}
                aria-hidden="true"
                className="flex animate-pulse items-center gap-4 px-6 py-5"
              >
                <div className="size-10 rounded-xl bg-subtle" />
                <div className="h-3 w-1/3 rounded-full bg-subtle" />
                <div className="ml-auto h-6 w-11 rounded-full bg-subtle" />
              </li>
            ))}
          {me && me.watches.length === 0 && (
            <li className="px-6 py-10 text-center text-ink-subtle">
              คุณยังไม่ได้ติดตามห้องน้ำใด กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่ห้องน้ำ
            </li>
          )}
          {me?.watches.map((w) => {
            const on = w.alertsEnabled
            return (
              <li key={w.bathroom.id} className="flex items-center gap-4 px-4 py-4 sm:px-6">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary-strong">
                  <ShowerHead className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-muted">{w.bathroom.name}</p>
                  <p className="text-xs text-ink-subtle">
                    {on ? 'รับอีเมลเมื่อพบการล้ม' : 'ปิดอยู่ จะไม่ได้รับอีเมล'}
                  </p>
                </div>
                <Switch
                  on={on}
                  label={`แจ้งเตือนทางอีเมล ${w.bathroom.name}`}
                  disabled={saving.has(w.bathroom.id)}
                  onClick={() => toggle(w)}
                />
              </li>
            )
          })}
        </ul>
      </section>

      <SoundSettings />
    </div>
  )
}
