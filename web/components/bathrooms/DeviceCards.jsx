'use client'

// Tx/Rx device cards on the admin dashboard. MOCK data (lib/mock-devices.js), and they say so.
import { ChevronRight, Cpu, Router } from 'lucide-react'
import AreaSpark from '@/components/hub/AreaSpark'
import SideCard from '@/components/hub/SideCard'
import { HISTORY_SECONDS, TARGET_HZ, getDevice, statusOf } from '@/lib/mock-devices'
import { STATE_STYLES, useDeviceTick } from './DeviceStatus'

const SIGNAL_LABEL = { ok: 'สัญญาณแรงดี', warn: 'สัญญาณอ่อน', bad: 'สัญญาณขาด' }
const SIGNAL_TAG = { ok: 'hub-tag-ok', warn: 'hub-tag-warn', bad: 'hub-tag-bad' }

function MockTag() {
  return (
    <span className="hub-mock" title="ค่าสัญญาณและสถานะอุปกรณ์เป็นข้อมูลจำลอง">
      ข้อมูลจำลอง
    </span>
  )
}

/** Average with two neighbours each side, so the line reads as a trend @param {number[]} list */
const smooth = (list) =>
  list.map((_, i) => {
    const part = list.slice(Math.max(0, i - 2), i + 3)
    return part.reduce((a, b) => a + b, 0) / part.length
  })

/** Packet rate, updated every second @param {{ bathroomId: number }} props */
export function LiveHz({ bathroomId }) {
  useDeviceTick(1000)
  const device = getDevice(bathroomId)
  const { flowing, link } = statusOf(device)
  return (
    <span
      className={`whitespace-nowrap tabular-nums ${link === 'ok' ? '' : STATE_STYLES[link].text}`}
      title="ข้อมูลจำลอง"
    >
      {flowing ? device.hz.toFixed(1) : '0'} Hz
    </span>
  )
}

/** @param {{ bathroomId: number }} props */
export function SignalCard({ bathroomId }) {
  useDeviceTick(1000)
  const device = getDevice(bathroomId)
  const { flowing, link } = statusOf(device)
  const state = link === 'unknown' ? 'bad' : link
  return (
    <SideCard title="สัญญาณ Wi-Fi" note={`${HISTORY_SECONDS} วินาที`} right={<MockTag />}>
      <div className="hub-spark">
        <div>
          <p className="whitespace-nowrap text-sm text-ink-muted">
            <b className="hub-big">{flowing ? device.hz.toFixed(1) : '0'}</b> Hz
          </p>
          <span className={`hub-tag ${SIGNAL_TAG[state]}`}>{SIGNAL_LABEL[state]}</span>
        </div>
        <AreaSpark
          key={bathroomId}
          values={smooth(device.history)}
          max={TARGET_HZ * 1.1}
          ticks={[TARGET_HZ, TARGET_HZ / 2, 0]}
          tone={state === 'ok' ? 'accent' : state}
          label="อัตราแพ็กเก็ตที่ Rx ได้รับ (ข้อมูลจำลอง)"
        />
      </div>
    </SideCard>
  )
}

/** @param {{ bathroomId: number, onOpen?: () => void }} props  onOpen: the 3D status window */
export function DevicesCard({ bathroomId, onOpen }) {
  useDeviceTick(1000)
  const status = statusOf(getDevice(bathroomId))
  const units = /** @type {const} */ ([
    ['ตัวส่ง Tx', Router, status.tx],
    ['ตัวรับ Rx', Cpu, status.rx],
  ])
  const good = status.tx === 'ok' && status.rx === 'ok'
  return (
    <SideCard
      title="อุปกรณ์ในห้อง"
      note={
        <span className={`text-[13.5px] ${good ? 'text-primary-strong' : 'text-danger-strong'}`}>
          {good ? 'ทำงานครบ' : 'ขาดการติดต่อ'}
        </span>
      }
      right={
        <span className="flex items-center">
          <MockTag />
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              className="-mr-2 grid size-8 place-items-center rounded-lg text-ink-subtle transition-colors hover:bg-subtle hover:text-ink"
              aria-label="ดูสถานะอุปกรณ์แบบ 3 มิติ"
              title="ดูสถานะอุปกรณ์แบบ 3 มิติ"
            >
              <ChevronRight className="size-5" />
            </button>
          )}
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        {units.map(([name, Icon, state]) => (
          <div key={name} className="flex min-w-0 items-center gap-2.5">
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-xl bg-subtle transition-colors ${STATE_STYLES[state].text}`}
            >
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 text-sm leading-tight">
              <span className="block font-medium text-ink">{name}</span>
              <span className="block text-[13px] text-ink-subtle">{STATE_STYLES[state].label}</span>
            </span>
          </div>
        ))}
      </div>
    </SideCard>
  )
}
