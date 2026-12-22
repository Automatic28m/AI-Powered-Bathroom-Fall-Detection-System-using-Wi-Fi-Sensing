'use client'

// "จำลองการล้ม" on the dashboard, for demos: adds one fake fall to a chosen bathroom, or
// removes all simulated falls. Only rendered with ALLOW_FALL_SIMULATION=1; the API checks
// it again (/api/simulate-fall).
import { useState } from 'react'
import { useBathroomOptions } from '@/components/bathrooms/useBathroomOptions'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import Field from '@/components/Field'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import Modal from '@/components/Modal'
import { FormError } from '@/components/Notice'
import { apiRequest } from '@/lib/client-api'
import { SIMULATED_MODEL_VERSION } from '@/prisma/test-model-versions.mjs'

/**
 * @param {{ open: boolean, onClose: () => void, onDone: (message: string) => void }} props
 */
export default function SimulateFallModal({ open, onClose, onDone }) {
  return (
    <Modal open={open} title="จำลองการล้ม" onClose={onClose}>
      <SimulateForm onClose={onClose} onDone={onDone} />
    </Modal>
  )
}

/** @param {{ onClose: () => void, onDone: (message: string) => void }} props */
function SimulateForm({ onClose, onDone }) {
  const { houses } = useHouseOptions()
  const [houseId, setHouseId] = useState('')
  const [bathroomId, setBathroomId] = useState('')
  const bathrooms = useBathroomOptions(houseId)
  const { alerts, dismiss } = useFallAlerts()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  /** @param {'POST' | 'DELETE'} method @param {object} [body] */
  async function send(method, body) {
    setPending(true)
    setError('')
    const res = await apiRequest('/api/simulate-fall', { method, body })
    setPending(false)
    if (res.ok) return res.data
    setError(res.error.message)
    return null
  }

  /** @param {React.FormEvent} event */
  async function submit(event) {
    event.preventDefault()
    if (!(await send('POST', { bathroomId: Number(bathroomId) }))) return
    onDone('จำลองการล้มแล้ว')
    onClose()
  }

  async function removeAll() {
    const data = await send('DELETE')
    if (!data) return
    // Their banners would open a fall that no longer exists
    alerts.filter((a) => a.modelVersion === SIMULATED_MODEL_VERSION).forEach((a) => dismiss(a.id))
    onDone(data.removed > 0 ? `ลบการล้มจำลองแล้ว ${data.removed} รายการ` : 'ไม่มีการล้มจำลองในระบบ')
    onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-xl bg-warning/15 px-4 py-3 text-sm leading-relaxed text-warning-strong">
        ทุกคนในบ้านที่เลือกจะเห็นแถบเตือนสีแดงและได้ยินเสียงเตือนเหมือนจริง และถ้าระบบอีเมลเปิดอยู่
        ผู้ติดตามห้องนั้นจะได้รับอีเมลจริงด้วย
      </p>
      <FormError message={error} />
      <Field id="sim-house" label="บ้าน">
        <select
          id="sim-house"
          value={houseId}
          onChange={(e) => {
            setHouseId(e.target.value)
            setBathroomId('')
          }}
          className="sedap-input"
        >
          <option value="">เลือกบ้าน</option>
          {houses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="sim-bathroom" label="ห้องน้ำ">
        <select
          id="sim-bathroom"
          value={bathroomId}
          onChange={(e) => setBathroomId(e.target.value)}
          className="sedap-input disabled:bg-subtle"
          disabled={!houseId}
        >
          <option value="">{houseId ? 'เลือกห้องน้ำ' : 'เลือกบ้านก่อน'}</option>
          {bathrooms.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
        <button
          type="button"
          onClick={removeAll}
          disabled={pending}
          className="sedap-btn-outline text-danger-strong"
        >
          ลบการล้มจำลองทั้งหมด
        </button>
        <button type="submit" className="sedap-btn-primary h-11" disabled={pending || !bathroomId}>
          {pending ? 'กำลังดำเนินการ…' : 'จำลองการล้ม'}
        </button>
      </div>
    </form>
  )
}
