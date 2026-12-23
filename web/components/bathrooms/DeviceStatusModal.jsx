'use client'

// Live status of one bathroom's Tx/Rx pair: 3D room, packet rate, last 60 seconds.
// Mock data for now (lib/mock-devices.js); the scenario buttons are for demos.
import { useEffect } from 'react'
import Modal from '@/components/Modal'
import {
  HISTORY_SECONDS,
  SCENARIOS,
  TARGET_HZ,
  getDevice,
  mockTxMac,
  setMode,
  statusOf,
} from '@/lib/mock-devices'
import BathroomScene from './BathroomScene'
import { Dot, STATE_STYLES, useDeviceTick } from './DeviceStatus'

/** @typedef {import('@/lib/bathrooms').BathroomItem} BathroomItem */
/** @typedef {import('@/lib/mock-devices').DeviceState} DeviceState */

const PANEL = 'rounded-[20px] border border-line bg-surface/70 p-[18px]'
const PANEL_TITLE =
  'mb-2.5 flex items-center justify-between gap-2 text-[15px] font-bold text-ink-muted'

/** @param {number} ms */
function ago(ms) {
  const s = Math.round(ms / 1000)
  if (s < 2) return 'เมื่อสักครู่'
  return s < 60 ? `${s} วินาทีที่แล้ว` : `${Math.floor(s / 60)} นาทีที่แล้ว`
}

/**
 * @param {{
 *   bathroom: BathroomItem | null,
 *   bathrooms: BathroomItem[],
 *   onSelect: (id: number) => void,
 *   onClose: () => void,
 * }} props
 */
export default function DeviceStatusModal({ bathroom, bathrooms, onSelect, onClose }) {
  const open = bathroom !== null
  useEffect(() => {
    if (!open) return undefined
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [open])

  return (
    <Modal
      open={open}
      title={bathroom?.name ?? ''}
      onClose={onClose}
      maxWidth="max-w-[1320px]"
      className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto sm:max-h-[calc(100dvh-2rem)] sm:!p-6"
    >
      {bathroom && (
        <DeviceStatusBody bathroom={bathroom} bathrooms={bathrooms} onSelect={onSelect} />
      )}
    </Modal>
  )
}

/** @param {{ bathroom: BathroomItem, bathrooms: BathroomItem[], onSelect: (id: number) => void }} props */
function DeviceStatusBody({ bathroom, bathrooms, onSelect }) {
  useDeviceTick(250)
  const now = Date.now()
  const device = getDevice(bathroom.id)
  const status = statusOf(device, now)
  const { flowing } = status

  return (
    <>
      <div className="-mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[15px] text-ink-subtle">
        <span>{bathroom.house.name}</span>
        <span>
          Rx MAC <span className="font-mono text-[13px]">{bathroom.rxMac}</span>
        </span>
        <span>
          ช่อง Wi-Fi <b>{device.channel}</b>
        </span>
        <span className="rounded-full bg-state-unknown-bg px-3 py-0.5 text-xs font-semibold text-state-unknown">
          ข้อมูลจำลอง
        </span>
      </div>

      <div className="my-4 flex gap-2 overflow-x-auto p-0.5" role="group" aria-label="เลือกห้องน้ำ">
        {bathrooms.map((b) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={b.id === bathroom.id}
            onClick={() => onSelect(b.id)}
            className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
              b.id === bathroom.id
                ? 'border-ink bg-ink text-page'
                : 'border-line bg-surface/55 text-ink-muted hover:border-line-strong'
            }`}
          >
            <Dot className={STATE_STYLES[statusOf(getDevice(b.id), now).link].text} />
            {b.name}
          </button>
        ))}
      </div>

      <div className="grid gap-[18px] lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <BathroomScene bathroomId={bathroom.id} />

        <div className="flex min-w-0 flex-col gap-3.5">
          <section className={PANEL}>
            <h3 className={PANEL_TITLE}>
              อัตรารับสัญญาณ Tx → Rx
              <span
                className={`inline-flex h-[34px] shrink-0 items-center rounded-full px-3.5 text-sm font-semibold ${STATE_STYLES[status.link].chip}`}
              >
                {STATE_STYLES[status.link].label}
              </span>
            </h3>
            <div className="flex flex-wrap items-baseline gap-2">
              <b
                className={`text-5xl leading-none tracking-tight tabular-nums xl:text-[64px] ${STATE_STYLES[status.link].text}`}
              >
                {flowing ? device.hz.toFixed(1) : '0'}
              </b>
              <span className="text-xl font-bold text-ink-subtle">Hz</span>
              <span className="ml-auto text-sm text-ink-subtle">เป้าหมาย {TARGET_HZ} Hz</span>
            </div>
            <dl className="mt-3.5 grid grid-cols-3 gap-2">
              <Stat
                label="RSSI"
                value={flowing && device.rssi !== null ? `−${Math.abs(device.rssi)} dBm` : '—'}
              />
              <Stat label="Packet loss" value={flowing ? `${device.loss.toFixed(1)}%` : '100%'} />
              <Stat label="แพ็กเก็ตล่าสุด" value={ago(now - device.lastPacket)} />
            </dl>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <DeviceCard
              name="Tx · ตัวส่ง"
              state={status.tx}
              note={{ bad: 'Rx ไม่ได้รับเฟรมจาก Tx', unknown: 'รอ Rx กลับมา' }[String(status.tx)]}
              rows={[
                ['BSSID', mockTxMac(bathroom.rxMac), true],
                ['บทบาท', 'ESP32 AP'],
                ['ส่งออก', flowing ? `${Math.round(device.hz)} Hz` : '—'],
              ]}
            />
            <DeviceCard
              name="Rx · ตัวรับ"
              state={status.rx}
              note={status.rx === 'bad' ? 'ไม่มี heartbeat' : undefined}
              rows={[
                ['MAC', bathroom.rxMac, true],
                ['Heartbeat', ago(now - device.lastInfo)],
                ['Gateway', 'Pi · UDP'],
              ]}
            />
          </div>

          <section className={PANEL}>
            <h3 className={PANEL_TITLE}>
              {HISTORY_SECONDS} วินาทีล่าสุด
              <span className="text-[13px] font-medium text-ink-subtle">Hz ต่อวินาที</span>
            </h3>
            <RateChart history={device.history} state={status.link} />
          </section>

          <section className={PANEL}>
            <h3 className={PANEL_TITLE}>จำลองสถานการณ์ (สำหรับเดโม)</h3>
            <div className="flex flex-wrap gap-2">
              {SCENARIOS.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={device.mode === mode}
                  onClick={() => setMode(bathroom.id, mode)}
                  className={`h-11 rounded-[14px] border px-3.5 text-sm font-semibold ${
                    device.mode === mode
                      ? 'border-ink bg-ink text-page'
                      : 'border-line bg-surface/70 text-ink-muted hover:border-line-strong'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className={PANEL}>
            <h3 className={PANEL_TITLE}>เกณฑ์สี</h3>
            <ul className="grid gap-1.5 text-sm text-ink-muted">
              <Rule state="ok">≥ 90 Hz, loss &lt; 5%, RSSI &gt; −70 dBm</Rule>
              <Rule state="warn">50–90 Hz หรือ RSSI อ่อน หรือ loss สูง</Rule>
              <Rule state="bad">
                &lt; 50 Hz หรือไม่มีแพ็กเก็ตเกิน 3 วินาที; Rx ขาดเมื่อไม่มี heartbeat เกิน 6 วินาที
              </Rule>
              <Rule state="unknown">Tx ตรวจไม่ได้ขณะที่ Rx ขาด เพราะดู Tx ผ่าน Rx เท่านั้น</Rule>
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}

/** @param {{ label: string, value: string }} props */
function Stat({ label, value }) {
  return (
    <div className="rounded-[14px] bg-subtle px-3 py-2.5">
      <dt className="text-[13px] text-ink-subtle">{label}</dt>
      <dd className="text-base font-bold tabular-nums text-ink">{value}</dd>
    </div>
  )
}

/**
 * @param {{
 *   name: string,
 *   state: DeviceState,
 *   note?: string,
 *   rows: [label: string, value: string, mono?: boolean][],
 * }} props
 */
function DeviceCard({ name, state, note, rows }) {
  const { label, text } = STATE_STYLES[state]
  return (
    <section className="min-w-0 rounded-[18px] border border-line bg-surface/70 p-3.5">
      <h3 className={`flex items-center gap-3 pl-1 font-bold ${text}`}>
        <span className="relative size-3.5 shrink-0 rounded-full bg-current" aria-hidden="true">
          <span className="absolute -inset-[5px] rounded-full bg-current opacity-20" />
        </span>
        {name}
      </h3>
      <p className={`mb-1.5 mt-2 text-sm font-bold ${text}`}>
        {label}
        {note && ` · ${note}`}
      </p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-0.5 text-[13px]">
        {rows.map(([key, value, mono]) => (
          <div key={key} className="contents">
            <dt className="text-ink-subtle">{key}</dt>
            <dd
              className={`whitespace-nowrap text-right tabular-nums text-ink ${mono ? 'font-mono text-xs' : ''}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** @param {{ state: DeviceState, children: React.ReactNode }} props */
function Rule({ state, children }) {
  return (
    <li className="flex items-baseline gap-2">
      <Dot className={STATE_STYLES[state].text} />
      <span>
        <b>{STATE_STYLES[state].label}</b> {children}
      </span>
    </li>
  )
}

const CHART_MAX = 110

/** @param {{ history: number[], state: DeviceState }} props */
function RateChart({ history, state }) {
  const last = history.length - 1
  const line = history.map((hz, i) => `${(i / last) * 100},${CHART_MAX - hz}`).join(' ')
  /** @param {number} hz */
  const top = (hz) => `${((CHART_MAX - hz) / CHART_MAX) * 100}%`
  return (
    <div
      role="img"
      aria-label={`กราฟอัตรารับสัญญาณย้อนหลัง ${HISTORY_SECONDS} วินาที`}
      className="text-xs text-ink-subtle"
    >
      <div className="relative ml-7 mr-1.5 h-24">
        {[90, 50, 0].map((hz) => (
          <div
            key={hz}
            className={`absolute inset-x-0 ${hz ? 'border-t border-dashed border-line-strong' : ''}`}
            style={{ top: top(hz) }}
          >
            <span className="absolute -left-7 -translate-y-1/2">{hz}</span>
          </div>
        ))}
        <div className={STATE_STYLES[state].text}>
          <svg
            viewBox={`0 0 100 ${CHART_MAX}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden="true"
          >
            <polygon
              points={`0,${CHART_MAX} ${line} 100,${CHART_MAX}`}
              fill="currentColor"
              opacity="0.12"
            />
            <polyline
              points={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute -right-1 size-2 -translate-y-1/2 rounded-full bg-current"
            style={{ top: top(history[last]) }}
          />
        </div>
      </div>
      <div className="ml-7 mt-1.5 flex justify-between">
        <span>−{HISTORY_SECONDS} วิ</span>
        <span>ตอนนี้</span>
      </div>
    </div>
  )
}
