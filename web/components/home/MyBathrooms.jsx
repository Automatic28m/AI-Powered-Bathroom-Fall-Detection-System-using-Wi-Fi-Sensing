'use client'

// /home/bathrooms: the bathrooms the user watches, in plain words. Like the admin's bathroom
// page without devices, MACs or files: has anyone fallen, is the system still working, when was
// it last set up, are email alerts on, and the latest falls. Whether the system works comes from
// MOCK data (lib/mock-devices.js) and the page says so.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Bath, CalendarCheck, ChevronRight, History, Mail, ShieldCheck } from 'lucide-react'
import { useDeviceTick } from '@/components/bathrooms/DeviceStatus'
import { useOnFall } from '@/components/falls/FallAlertsProvider'
import Card from '@/components/hub/Card'
import Notice, { useNotice } from '@/components/Notice'
import PageHeader from '@/components/PageHeader'
import StatusText from '@/components/StatusText'
import Switch from '@/components/Switch'
import { apiRequest } from '@/lib/client-api'
import { formatAgo, isTestFall, TEST_FALL_LABEL } from '@/lib/fall-display'
import { toneOf } from '@/lib/fall-tone'
import { formatDate, formatDateTime } from '@/lib/format'
import { getDevice, statusOf } from '@/lib/mock-devices'
import { useList } from '@/lib/use-list'
import { useNow } from '@/lib/use-now'

/**
 * @typedef {object} MyBathroom
 * @property {number} id
 * @property {string} name
 * @property {boolean} alertsEnabled
 * @property {string | null} lastCalibratedAt
 * @property {import('@/lib/bathrooms').Calibration} calibration
 * @property {string | null} lastFallAt
 * @property {number} fallsIn30Days
 */
/** @typedef {'ok' | 'warn' | 'bad' | 'off' | 'info'} Tone  info: a fact, not a warning */
/** @typedef {{ key: string, icon: React.ComponentType<{ className?: string }>, title: string, value: string, note?: string, tone: Tone }} Check */

const FALLS_SHOWN = 8

/** Icon colors of a check row @type {Record<Tone, string>} */
const ICON = {
  ok: 'bg-state-ok-bg text-state-ok',
  warn: 'bg-state-warn-bg text-state-warn',
  bad: 'bg-state-bad-bg text-state-bad',
  off: 'bg-subtle text-ink-subtle',
  info: 'bg-subtle text-accent-strong',
}

/**
 * The four things a family member wants to know, each as one plain sentence
 * @param {MyBathroom} room
 * @param {Date} now
 * @returns {Check[]}
 */
function checksOf(room, now) {
  const fall = toneOf({ lastFallAt: room.lastFallAt }, now)
  const sensor = statusOf(getDevice(room.id)).link
  const { status, dueAt } = room.calibration
  return [
    {
      key: 'fall',
      icon: History,
      title: 'การล้ม',
      tone: fall !== 'calm' ? 'bad' : room.fallsIn30Days ? 'info' : 'ok',
      value:
        fall === 'recent'
          ? 'เพิ่งพบการล้ม'
          : fall === 'today'
            ? 'มีการล้มวันนี้'
            : room.fallsIn30Days
              ? `${room.fallsIn30Days} ครั้งใน 30 วัน`
              : 'ไม่พบการล้มใน 30 วัน',
      note: room.lastFallAt
        ? `ล้มล่าสุด ${formatAgo(room.lastFallAt, now)} (${formatDate(room.lastFallAt)})`
        : 'ยังไม่เคยพบการล้ม',
    },
    {
      key: 'system',
      icon: ShieldCheck,
      title: 'ระบบตรวจจับ',
      tone: sensor === 'ok' ? 'ok' : sensor === 'warn' ? 'warn' : 'bad',
      value: sensor === 'ok' ? 'ทำงานอยู่' : sensor === 'warn' ? 'ทำงาน แต่ไม่เสถียร' : 'มีปัญหา',
      note:
        sensor === 'ok'
          ? 'ระบบกำลังเฝ้าดูห้องนี้อยู่'
          : sensor === 'warn'
            ? 'อาจพลาดการล้มบางครั้ง ถ้าเป็นนานให้แจ้งผู้ดูแลระบบ'
            : 'ตอนนี้ระบบตรวจจับการล้มไม่ได้ กรุณาแจ้งผู้ดูแลระบบ',
    },
    {
      key: 'setup',
      icon: CalendarCheck,
      title: 'การตั้งค่าเครื่อง',
      tone: status === 'ok' ? 'ok' : status === 'due' ? 'warn' : 'off',
      value: status === 'ok' ? 'ตั้งค่าแล้ว' : status === 'due' ? 'ควรให้ช่างตั้งค่าใหม่' : 'ยังไม่ได้ตั้งค่า',
      note:
        status === 'never' || !room.lastCalibratedAt
          ? 'ช่างจะบันทึกค่าห้องว่างก่อนเริ่มใช้งาน'
          : `ตั้งค่าล่าสุด ${formatDate(room.lastCalibratedAt)}${
              dueAt ? ` · ครบกำหนด ${formatDate(dueAt)}` : ''
            }`,
    },
  ]
}

/** The headline of a room: the worst of its checks @param {Check[]} checks */
function headlineOf(checks) {
  const order = /** @type {Tone[]} */ (['bad', 'warn', 'off'])
  for (const tone of order) {
    const hit = checks.find((c) => c.tone === tone)
    if (hit) return { tone, text: hit.value }
  }
  return { tone: /** @type {Tone} */ ('ok'), text: 'ปกติ ระบบเฝ้าดูอยู่' }
}

export default function MyBathrooms() {
  const now = useNow()
  const [rooms, setRooms] = useState(/** @type {MyBathroom[] | null} */ (null))
  const [loadError, setLoadError] = useState('')
  const [picked, setPicked] = useState(/** @type {number | null} */ (null))
  const [saving, setSaving] = useState(false)
  const [notice, flash, closeNotice] = useNotice()
  useDeviceTick(1000)

  const load = useCallback(async () => {
    const res = await apiRequest('/api/me/bathrooms')
    if (res.ok) {
      setRooms(res.data.items)
      setLoadError('')
    } else {
      setLoadError(res.error.code === 'NETWORK' ? res.error.message : 'โหลดข้อมูลห้องน้ำไม่สำเร็จ')
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useOnFall(() => load())

  const room = rooms?.find((r) => r.id === picked) ?? rooms?.[0] ?? null
  const falls = useList(
    '/api/fall-events',
    { page: 1, pageSize: FALLS_SHOWN, bathroomId: room?.id ?? -1, counted: 1 },
    'โหลดประวัติการล้มไม่สำเร็จ'
  )
  useOnFall(() => falls.reload())

  /** @param {MyBathroom} r */
  async function toggleEmail(r) {
    const next = !r.alertsEnabled
    const set = (/** @type {boolean} */ on) =>
      setRooms((list) => list && list.map((x) => (x.id === r.id ? { ...x, alertsEnabled: on } : x)))
    set(next)
    setSaving(true)
    const res = await apiRequest(`/api/me/watchers/${r.id}`, {
      method: 'PATCH',
      body: { alertsEnabled: next },
    })
    setSaving(false)
    if (res.ok) flash(`${next ? 'เปิด' : 'ปิด'}อีเมลแจ้งเตือนของ ${r.name} แล้ว`)
    else {
      set(!next)
      flash(res.error.message || 'บันทึกไม่สำเร็จ กรุณาลองใหม่', 'error')
    }
  }

  const checks = room && now ? checksOf(room, now) : []

  return (
    <div className="hub-sheet">
      <PageHeader
        title="ห้องน้ำของฉัน"
        subtitle="สถานะของห้องน้ำที่คุณติดตาม สรุปเป็นข้อ ๆ ให้อ่านง่าย"
        note={rooms ? (rooms.length ? `ติดตาม ${rooms.length} ห้อง` : 'ยังไม่มีห้องที่ติดตาม') : 'กำลังโหลด…'}
      />
      <Notice notice={notice} onClose={closeNotice} />
      {loadError && <Notice inline notice={{ message: loadError, tone: 'error' }} />}

      {rooms && rooms.length === 0 && (
        <div className="sedap-card text-center text-ink-muted">
          <Bath className="mx-auto mb-2 size-8 text-ink-subtle" />
          ยังไม่มีห้องน้ำที่คุณติดตาม กรุณาติดต่อผู้ดูแลระบบให้เพิ่มห้องให้
        </div>
      )}

      {rooms && rooms.length > 0 && now && (
        <>
          {/* One card per room: the headline says if anything needs attention */}
          <div
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
            role="group"
            aria-label="เลือกห้องน้ำ"
          >
            {rooms.map((r) => {
              const head = headlineOf(checksOf(r, now))
              const on = r.id === room?.id
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked(r.id)}
                  className={`sedap-card flex items-center gap-3.5 text-left transition-shadow ${
                    on ? 'ring-2 ring-accent' : 'hover:shadow-pop'
                  }`}
                >
                  <span
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl ${ICON[head.tone]}`}
                  >
                    <Bath className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[17px] font-semibold text-ink">{r.name}</b>
                    <StatusText tone={head.tone} className="text-[15px]">
                      {head.text}
                    </StatusText>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-subtle" />
                </button>
              )
            })}
          </div>

          {room && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card
                title={room.name}
                sub="สถานะทั่วไป"
                tools={<span className="hub-mock">สถานะระบบเป็นข้อมูลจำลอง</span>}
              >
                <ul className="grid gap-2.5">
                  {checks.map(({ key, icon: Icon, title, value, note, tone }) => (
                    <li
                      key={key}
                      className="flex items-start gap-3.5 rounded-2xl bg-subtle/60 p-3.5"
                    >
                      <span
                        className={`grid size-11 shrink-0 place-items-center rounded-xl ${ICON[tone]}`}
                      >
                        <Icon className="size-[22px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm text-ink-subtle">{title}</span>
                        <b className="block text-[18px] font-semibold leading-snug text-ink">
                          {value}
                        </b>
                        {note && <span className="block text-sm text-ink-muted">{note}</span>}
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center gap-3.5 rounded-2xl bg-subtle/60 p-3.5">
                    <span
                      className={`grid size-11 shrink-0 place-items-center rounded-xl ${
                        room.alertsEnabled ? ICON.ok : ICON.off
                      }`}
                    >
                      <Mail className="size-[22px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-ink-subtle">อีเมลแจ้งเตือนถึงคุณ</span>
                      <b className="block text-[18px] font-semibold leading-snug text-ink">
                        {room.alertsEnabled ? 'เปิดอยู่' : 'ปิดอยู่'}
                      </b>
                      <span className="block text-sm text-ink-muted">
                        {room.alertsEnabled
                          ? 'เมื่อพบการล้ม ระบบจะส่งอีเมลถึงคุณ'
                          : 'คุณจะไม่ได้รับอีเมลเมื่อห้องนี้มีการล้ม'}
                      </span>
                    </span>
                    <Switch
                      on={room.alertsEnabled}
                      label={`อีเมลแจ้งเตือนของ ${room.name}`}
                      onClick={() => toggleEmail(room)}
                      disabled={saving}
                    />
                  </li>
                </ul>
              </Card>

              <Card
                title="การล้มล่าสุดในห้องนี้"
                sub={`${FALLS_SHOWN} ครั้งล่าสุด ไม่นับที่ยืนยันว่าแจ้งเตือนผิด`}
                tools={
                  <Link href="/home" className="sedap-btn-outline h-9 px-3">
                    ดูทั้งหมด
                  </Link>
                }
              >
                {falls.loading && !falls.data.items.length ? (
                  <p className="text-ink-subtle">กำลังโหลด…</p>
                ) : falls.error ? (
                  <p className="text-danger-strong">{falls.error}</p>
                ) : falls.data.items.length === 0 ? (
                  <p className="text-ink-muted">ยังไม่เคยพบการล้มในห้องนี้</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {falls.data.items.map((f) => (
                      <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block text-ink">{formatDateTime(f.detectedAt)}</span>
                          <span className="block text-sm text-ink-subtle">
                            {formatAgo(f.detectedAt, now)}
                          </span>
                        </span>
                        {isTestFall(f) && (
                          <span className="hub-mock shrink-0">{TEST_FALL_LABEL}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}
