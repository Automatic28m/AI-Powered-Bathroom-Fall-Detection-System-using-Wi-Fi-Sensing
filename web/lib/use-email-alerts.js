'use client'

// Email alerts of one bathroom, on or off (WU-3, WU-4). The switch changes at once
// (PATCH /api/me/watchers/:id) and goes back if saving fails.
import { useState } from 'react'
import { apiRequest } from '@/lib/client-api'

/** @typedef {import('@/lib/use-my-house').MyHouse} MyHouse */

/**
 * @param {React.Dispatch<React.SetStateAction<MyHouse | null>>} setData  from useMyHouse
 * @param {(message: string, tone?: 'ok' | 'error') => void} flash  from useNotice
 */
export function useEmailAlerts(setData, flash) {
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

  /** @param {MyHouse['watches'][number]} w */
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

  return { saving, toggle }
}
