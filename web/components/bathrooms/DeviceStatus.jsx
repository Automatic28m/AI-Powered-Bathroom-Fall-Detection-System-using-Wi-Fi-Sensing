'use client'

// Tx/Rx status lights: green, yellow, red, and grey for "unknown" (mock data, lib/mock-devices.js)
import { useEffect, useReducer } from 'react'
import { getDevice, statusOf, subscribe } from '@/lib/mock-devices'

/** @typedef {import('@/lib/mock-devices').DeviceState} DeviceState */

/** @type {Record<DeviceState, { label: string, text: string, chip: string }>} */
export const STATE_STYLES = {
  ok: { label: 'ปกติ', text: 'text-state-ok', chip: 'bg-state-ok-bg text-state-ok' },
  warn: { label: 'ต้องเฝ้าดู', text: 'text-state-warn', chip: 'bg-state-warn-bg text-state-warn' },
  bad: {
    label: 'ขาดการเชื่อมต่อ',
    text: 'text-state-bad',
    chip: 'bg-state-bad-bg text-state-bad',
  },
  unknown: {
    label: 'ไม่ทราบ',
    text: 'text-state-unknown',
    chip: 'bg-state-unknown-bg text-state-unknown',
  },
}

/** Draws the component again every `ms` with fresh values @param {number} ms */
export function useDeviceTick(ms) {
  const [, redraw] = useReducer((/** @type {number} */ n) => n + 1, 0)
  useEffect(() => subscribe(redraw, ms), [ms])
}

/** @param {{ className?: string }} props */
export function Dot({ className = '' }) {
  return (
    <span
      className={`inline-block size-2.5 shrink-0 rounded-full bg-current ${className}`}
      aria-hidden="true"
    />
  )
}

/** Table cell: Tx light, Rx light, packet rate @param {{ bathroomId: number }} props */
export function DeviceStatusCell({ bathroomId }) {
  useDeviceTick(1000)
  const device = getDevice(bathroomId)
  const status = statusOf(device)
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {
        /** @type {const} */ ([
          ['Tx', status.tx],
          ['Rx', status.rx],
        ]).map(([name, state]) => (
          <span
            key={name}
            title={`${name}: ${STATE_STYLES[state].label}`}
            className={`inline-flex h-[30px] items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-bold ${STATE_STYLES[state].chip}`}
          >
            <Dot />
            {name}
            <span className="sr-only">{STATE_STYLES[state].label}</span>
          </span>
        ))
      }
      <span className="min-w-16 text-right font-bold tabular-nums text-ink-muted">
        {status.flowing ? device.hz.toFixed(1) : '0'} Hz
      </span>
    </span>
  )
}

/**
 * How many rooms are green, yellow and red
 * @param {{ bathroomIds: number[], partial: boolean }} props  partial = the list has more pages
 */
export function DeviceSummary({ bathroomIds, partial }) {
  useDeviceTick(1000)
  const links = bathroomIds.map((id) => statusOf(getDevice(id)).link)
  return (
    <div className="flex flex-wrap items-center gap-2">
      {
        /** @type {const} */ (['ok', 'warn', 'bad']).map((state) => (
          <span
            key={state}
            className={`inline-flex h-[34px] items-center gap-2 rounded-full px-3.5 text-sm font-semibold ${STATE_STYLES[state].chip}`}
          >
            <Dot />
            {STATE_STYLES[state].label} {links.filter((l) => l === state).length} ห้อง
          </span>
        ))
      }
      {partial && <span className="text-xs text-ink-subtle">นับเฉพาะห้องในหน้านี้</span>}
    </div>
  )
}
