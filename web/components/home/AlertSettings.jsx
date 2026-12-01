'use client'

// /home/alerts (WU-3, WU-4, Wireframes.md §8): each bathroom the user watches with
// one switch for email alerts. The switch saves at once (PATCH /api/me/watchers/:id)
// and goes back if saving fails.
import { useState } from 'react'
import { Mail, ShowerHead } from 'lucide-react'
import Notice, { useNotice } from '@/components/Notice'
import { apiRequest } from '@/lib/client-api'
import { useMyHouse } from '@/lib/use-my-house'

export default function AlertSettings() {
  const { data: me, setData, error } = useMyHouse()
  const [notice, flash] = useNotice()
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
        <h1 className="text-2xl font-semibold text-[#464255] sm:text-[2rem]">ตั้งค่าการแจ้งเตือน</h1>
        <p className="mt-1 text-sm text-[#a3a3a3]">
          เลือกห้องน้ำที่ต้องการรับอีเมลแจ้งเตือนทันทีเมื่อตรวจพบการล้ม
        </p>
      </div>

      <Notice notice={notice} />
      {error && (
        <p role="alert" className="rounded-[14px] bg-[#ff5b5b]/15 px-4 py-3 text-sm text-[#e64545]">
          {error}
        </p>
      )}

      <section className="sedap-card p-0">
        <ul className="divide-y divide-[#ebebeb]">
          {!me && !error && <li className="px-6 py-10 text-center text-[#a3a3a3]">กำลังโหลด…</li>}
          {me && me.watches.length === 0 && (
            <li className="px-6 py-10 text-center text-[#a3a3a3]">
              คุณยังไม่ได้ติดตามห้องน้ำใด กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่ห้องน้ำ
            </li>
          )}
          {me?.watches.map((w) => {
            const on = w.alertsEnabled
            return (
              <li key={w.bathroom.id} className="flex items-center gap-4 px-4 py-4 sm:px-6">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#00b074]/15 text-[#00b074]">
                  <ShowerHead className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#464255]">{w.bathroom.name}</p>
                  <p className="text-xs text-[#a3a3a3]">{me.house?.name}</p>
                </div>
                <span
                  className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold sm:inline-flex ${
                    on ? 'bg-[#00b074]/15 text-[#009663]' : 'bg-[#5e6c93]/15 text-[#5e6c93]'
                  }`}
                >
                  <Mail className="size-3.5" />
                  {on ? 'เปิดรับแจ้งเตือนทาง Email' : 'ปิดรับแจ้งเตือน'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`แจ้งเตือนทางอีเมล ${w.bathroom.name}`}
                  disabled={saving.has(w.bathroom.id)}
                  onClick={() => toggle(w)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                    on ? 'bg-[#00b074]' : 'bg-[#d0d6de]'
                  }`}
                >
                  <span
                    className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
                      on ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
