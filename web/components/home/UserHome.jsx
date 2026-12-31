'use client'

// /home (WU-2, Wireframes.md §8), "Night Hub" layout. Left: the picture of the chosen
// bathroom and the bathrooms the user watches with their email switch. Right: days without
// a fall, falls in the period, family in the same house, emergency call and the alarm
// sound. Below: falls per day, the day × time matrix of the house's falls (7/14/30 days,
// false alarms left out) and the latest falls with their heatmaps. Tapping a matrix cell
// narrows the table to that weekday and time slot. New falls arrive over SSE.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Bell,
  BellRing,
  Building2,
  CalendarDays,
  ChevronRight,
  Clock,
  History,
  Phone,
  ShieldCheck,
  Siren,
  Volume2,
  X,
} from 'lucide-react'
import { FallMatrix, FallsPerDayChart, trendText } from '@/components/falls/FallCharts'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import Pagination from '@/components/Pagination'
import PeriodSwitch from '@/components/PeriodSwitch'
import Card from '@/components/hub/Card'
import Dial from '@/components/hub/Dial'
import FallsSpark from '@/components/hub/FallsSpark'
import HubHero, { HeroChip } from '@/components/hub/HubHero'
import RoomTable from '@/components/hub/RoomTable'
import SideCard, { SideTile } from '@/components/hub/SideCard'
import Notice, { useNotice } from '@/components/Notice'
import Switch from '@/components/Switch'
import { ALARM_TONES } from '@/lib/alert-effects'
import { apiRequest } from '@/lib/client-api'
import { formatAgo } from '@/lib/fall-display'
import { cellLabel } from '@/lib/fall-matrix'
import { bangkokDay, daysBetween, newestFallFirst, toneOf, TONES } from '@/lib/fall-tone'
import { formatDate } from '@/lib/format'
import { useEmailAlerts } from '@/lib/use-email-alerts'
import { useList } from '@/lib/use-list'
import { useMyHouse } from '@/lib/use-my-house'
import { useNow } from '@/lib/use-now'
import { MATRIX_DAYS } from '@/lib/validators/fall-event'

// The project scope asks for at least the latest 10 falls (WU-2)
const PAGE_SIZE = 10

const TONE_ICONS = { beep: Volume2, siren: Siren, chime: Bell }
// The dial is full after this many days without a fall
const CALM_DAYS = 30

/** @param {{ userName?: string }} props */
export default function UserHome({ userName = '' }) {
  const { data: me, setData: setMe, error: meError } = useMyHouse()
  const [notice, flash, closeNotice] = useNotice()
  const { saving, toggle } = useEmailAlerts(setMe, flash)
  const [selectedId, setSelectedId] = useState(/** @type {number | null} */ (null))
  const [page, setPage] = useState(1)
  const [matrixDays, setMatrixDays] = useState(/** @type {number} */ (30))
  // The falls-per-day charts already have all the days, so their period is apart
  const [trendDays, setTrendDays] = useState(/** @type {number} */ (30))
  const { stats: matrix, error: matrixError, reload: reloadMatrix } = useMyMatrix(matrixDays)
  // The matrix cell the table is narrowed to, with the period it was picked in
  const [cell, setCell] = useState(
    /** @type {(import('@/lib/fall-matrix').MatrixCell & { from: string }) | null} */ (null)
  )
  const tableRef = useRef(/** @type {HTMLElement | null} */ (null))
  const falls = useList(
    '/api/fall-events',
    cell
      ? {
          page,
          pageSize: PAGE_SIZE,
          weekday: cell.weekday,
          slot: cell.slot,
          from: cell.from,
          counted: 1,
        }
      : { page, pageSize: PAGE_SIZE },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])
  // Falls in my house today: only the total is used (pageSize 1)
  const now = useNow() ?? new Date()
  const today = bangkokDay(now)
  const todayFalls = useList(
    '/api/fall-events',
    { page: 1, pageSize: 1, from: today, to: today, counted: 1 },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  useOnFall(() => {
    falls.reload()
    todayFalls.reload()
    reloadMatrix()
  })

  // A new fall brings its bathroom into the picture
  const newestAlert = alerts[0]
  useEffect(() => {
    if (newestAlert) setSelectedId(newestAlert.bathroom.id)
  }, [newestAlert])

  /** @param {import('@/lib/fall-matrix').MatrixCell} picked */
  function pickCell(picked) {
    if (!matrix) return
    const same = cell?.weekday === picked.weekday && cell?.slot === picked.slot
    setCell(same ? null : { ...picked, from: matrix.from })
    setPage(1)
    if (!same) tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /** @param {number} days */
  function changeMatrixDays(days) {
    setMatrixDays(days)
    setCell(null)
    setPage(1)
  }

  const noHouse = me !== null && me.house === null
  const series = matrix && [...matrix.earlier, ...matrix.series]
  const todayCount = todayFalls.data.total
  // The rooms the user watches, with their falls
  const rooms = useMemo(() => {
    const falls = new Map(matrix?.bathrooms.map((b) => [b.id, b]))
    return newestFallFirst(
      (me?.watches ?? []).map((w) => ({
        ...w.bathroom,
        watch: w,
        lastFallAt: falls.get(w.bathroom.id)?.lastFallAt ?? null,
        fallsInPeriod: falls.get(w.bathroom.id)?.fallsInPeriod ?? 0,
      }))
    )
  }, [me, matrix])
  const room = rooms.find((b) => b.id === selectedId) ?? rooms[0] ?? null
  const tone = room ? toneOf(room, now) : 'calm'
  const lastFall = (/** @type {string | null} */ at) => (at ? formatAgo(at, now) : 'ยังไม่เคย')

  /** @param {1 | -1} step */
  function stepRoom(step) {
    const i = rooms.findIndex((b) => b.id === room?.id)
    setSelectedId(rooms[(i + step + rooms.length) % rooms.length].id)
  }
  const status =
    todayCount > 0
      ? `พบการล้มวันนี้ ${todayCount} ครั้ง`
      : todayFalls.error || (todayFalls.loading ? 'กำลังโหลดข้อมูลบ้าน…' : 'วันนี้ยังไม่พบการล้ม')

  if (meError || noHouse) {
    return (
      <div className="hub-dash hub-solo">
        <HubHero name={userName || 'คุณ'} status="" tone="wait" />
        <section className="sedap-card">
          <h2>{meError ? 'โหลดข้อมูลไม่สำเร็จ' : 'ยังไม่ได้ผูกกับบ้าน'}</h2>
          <p role={meError ? 'alert' : undefined}>
            {meError || 'กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่บ้านและห้องน้ำที่ต้องการติดตาม'}
          </p>
        </section>
      </div>
    )
  }

  return (
    <>
      <Notice notice={notice} onClose={closeNotice} />
      <div className="hub-dash">
        <div className="hub-left">
          <HubHero
            name={userName || 'คุณ'}
            note={me?.house?.name}
            status={status}
            statusNote="เฝ้าระวังตลอด 24 ชั่วโมง"
            tone={todayCount > 0 ? 'bad' : todayFalls.loading || todayFalls.error ? 'wait' : 'ok'}
            alert={tone === 'recent'}
            room={room}
            onStep={rooms.length > 1 ? stepRoom : undefined}
            chips={
              room && (
                <>
                  <HeroChip
                    icon={tone === 'calm' ? ShieldCheck : AlertTriangle}
                    tone={TONES[tone].status}
                  >
                    {TONES[tone].label}
                  </HeroChip>
                  {me?.house && <HeroChip icon={Building2}>{me.house.name}</HeroChip>}
                  <HeroChip icon={Clock}>ล้มล่าสุด {lastFall(room.lastFallAt)}</HeroChip>
                </>
              )
            }
          />

          <RoomTable
            title="ห้องน้ำที่ติดตาม"
            count={
              me
                ? `${me.watches.length} ห้อง${
                    me.bathroomCount > me.watches.length ? ` จาก ${me.bathroomCount} ห้องในบ้าน` : ''
                  }`
                : undefined
            }
            tools={
              <Link href="/home/alerts" className="sedap-btn-outline h-10">
                ตั้งค่า
              </Link>
            }
            headers={['ล้มล่าสุด', `ใน ${matrixDays} วัน`]}
            actionHeader="อีเมลเตือน"
            rows={
              me
                ? rooms.map((b) => ({
                    id: b.id,
                    name: b.name,
                    sub: me.house?.name ?? '',
                    tone: toneOf(b, now),
                    cells: [lastFall(b.lastFallAt), `${b.fallsInPeriod} ครั้ง`],
                    action: (
                      <Switch
                        on={b.watch.alertsEnabled}
                        label={`แจ้งเตือนทางอีเมล ${b.name}`}
                        disabled={saving.has(b.id)}
                        onClick={() => toggle(b.watch)}
                      />
                    ),
                  }))
                : undefined
            }
            empty="คุณยังไม่ได้ติดตามห้องน้ำใด กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่ห้องน้ำ"
            selectedId={room?.id ?? null}
            onSelect={setSelectedId}
          />
        </div>

        <aside className="hub-right stagger" aria-label="ภาพรวมบ้านและการช่วยเหลือ">
          <CalmCard
            house={me?.house?.name}
            lastFallAt={matrix?.lastFallAt}
            now={now}
            days={matrixDays}
            total={matrix?.total}
          />
          <FallsSpark
            title="การล้มในบ้าน"
            series={series || undefined}
            days={trendDays}
            onDays={setTrendDays}
          />
          {/* The number of relatives is in the project scope (WU-2), so 0 is shown too */}
          {me && (
            <SideCard title="สมาชิกในบ้าน" note={`${me.members.length} คน`}>
              {me.members.length === 0 && (
                <p className="text-sm text-ink-subtle">ยังไม่มีญาติคนอื่นผูกกับบ้านนี้</p>
              )}
              <ul className="max-h-44 space-y-2 overflow-y-auto">
                {me.members.map((m) => (
                  <li key={m.id} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-sm font-semibold text-accent-strong">
                      {m.fullName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block truncate text-sm font-medium text-ink">
                        {m.fullName}
                      </span>
                      <span className="block truncate text-[13px] text-ink-subtle">
                        {m.username}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </SideCard>
          )}
          {/* The number only: the user dials it on their own phone */}
          <div className="sedap-card hub-sos">
            <Link href="/home/first-aid">
              <Phone className="size-6 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                <b>พบคนล้ม โทร 1669</b>
                <em>ดูวิธีช่วยเหลือทีละขั้น</em>
              </span>
              <ChevronRight className="size-[18px]" />
            </Link>
          </div>
          <SoundCard />
        </aside>
      </div>

      <div className="hub-more">
        <div className="hub-pair">
          <Card
            title="จำนวนการล้มรายวัน"
            sub={series ? trendText(series, trendDays) : matrixError || 'กำลังโหลด…'}
            tools={
              <PeriodSwitch
                value={trendDays}
                options={MATRIX_DAYS}
                onChange={setTrendDays}
                label="ช่วงเวลาของกราฟรายวัน"
              />
            }
          >
            {series ? (
              <FallsPerDayChart series={series.slice(-trendDays)} />
            ) : (
              !matrixError && <div className="h-64 animate-pulse rounded-xl bg-subtle" />
            )}
          </Card>
          <Card
            title="การล้มตามวันและช่วงเวลา"
            sub={matrixError || `รวม ${matrix?.total ?? '–'} ครั้ง กดช่องเพื่อดูเหตุการณ์ในช่วงนั้น`}
            tools={
              <PeriodSwitch
                value={matrixDays}
                options={MATRIX_DAYS}
                onChange={changeMatrixDays}
                label="ช่วงเวลาของตารางวันและเวลา"
              />
            }
          >
            {matrix ? (
              <FallMatrix matrix={matrix.matrix} onSelect={pickCell} selected={cell} />
            ) : (
              !matrixError && <div className="h-64 animate-pulse rounded-xl bg-subtle" />
            )}
          </Card>
        </div>

        <Card
          ref={tableRef}
          className="scroll-mt-24"
          title="การล้มล่าสุดในบ้าน"
          tools={
            cell && (
              <span className="hub-filter">
                เฉพาะ{cellLabel(cell)}
                <button
                  type="button"
                  onClick={() => {
                    setCell(null)
                    setPage(1)
                  }}
                  title="แสดงทั้งหมด"
                  aria-label="แสดงทั้งหมด"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            )
          }
        >
          <FallTable
            items={falls.data.items}
            loading={falls.loading}
            error={falls.error}
            emptyText={cell ? 'ไม่พบเหตุการณ์ในช่วงนี้' : 'ยังไม่มีเหตุการณ์การล้มในบ้านของคุณ'}
            showHouse={false}
            newIds={newIds}
          />
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={falls.data.total}
            unit="เหตุการณ์"
            disabled={falls.loading}
            onPage={setPage}
          />
        </Card>
      </div>
    </>
  )
}

/**
 * How many days since the last fall in the house
 * @param {{
 *   house?: string,
 *   lastFallAt: string | null | undefined,
 *   now: Date,
 *   days: number,
 *   total: number | undefined,
 * }} props  lastFallAt: undefined = loading, null = never
 */
function CalmCard({ house, lastFallAt, now, days, total }) {
  const calm = lastFallAt ? daysBetween(lastFallAt, now) : null
  return (
    <SideCard title="ไม่พบการล้มมาแล้ว" note={house}>
      <Dial
        value={lastFallAt === undefined ? undefined : calm}
        unit="วัน"
        note={
          lastFallAt === undefined
            ? 'กำลังโหลด…'
            : calm === null
              ? 'ยังไม่เคยพบการล้ม'
              : calm === 0
                ? 'พบการล้มวันนี้'
                : 'นับจากครั้งล่าสุด'
        }
        part={lastFallAt === null ? 1 : (calm ?? 0) / CALM_DAYS}
        late={calm === 0}
      />
      <div className="grid grid-cols-2 gap-2">
        <SideTile
          icon={History}
          title={lastFallAt ? formatDate(lastFallAt) : lastFallAt === null ? 'ไม่เคย' : '–'}
          note="ล้มล่าสุด"
        />
        <SideTile icon={CalendarDays} title={`${total ?? '–'} ครั้ง`} note={`ใน ${days} วัน`} />
      </div>
    </SideCard>
  )
}

/** The alarm sound of this device; volume and repeat are on /home/alerts */
function SoundCard() {
  const { soundOn, toggleSound, soundPrefs, changeSoundPrefs, testSound } = useFallAlerts()
  return (
    <SideCard
      title="เสียงเตือน"
      note={soundOn ? `ความดัง ${soundPrefs.volume}%` : 'ปิดอยู่'}
      right={<Switch on={soundOn} label="เสียงเตือนเมื่อพบการล้ม" onClick={toggleSound} />}
    >
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="เลือกเสียงเตือน">
        {ALARM_TONES.map((t) => {
          const on = soundPrefs.tone === t.value
          return (
            <SideTile
              key={t.value}
              icon={TONE_ICONS[t.value] ?? BellRing}
              title={t.label}
              hint={t.hint}
              on={on && soundOn}
              pressed={on}
              disabled={!soundOn}
              onClick={() => {
                changeSoundPrefs({ tone: t.value })
                testSound()
              }}
            />
          )
        })}
      </div>
    </SideCard>
  )
}

/**
 * @typedef {object} MyStats
 * @property {number} days
 * @property {string} from first Bangkok day of the period
 * @property {number[][]} matrix
 * @property {number} total
 * @property {{ day: string, count: number }[]} series falls per day, oldest first
 * @property {{ day: string, count: number }[]} earlier the 30 days before those
 * @property {string | null} lastFallAt newest fall in the house, ever
 * @property {{ id: number, lastFallAt: string | null, fallsInPeriod: number }[]} bathrooms
 */

/**
 * GET /api/me/stats/falls: the falls of the user's house. Only the newest request
 * may set state.
 * @param {number} days
 */
function useMyMatrix(days) {
  const [stats, setStats] = useState(/** @type {MyStats | null} */ (null))
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const reload = useCallback(async () => {
    const id = ++requestId.current
    const res = await apiRequest(`/api/me/stats/falls?days=${days}`)
    if (id !== requestId.current) return
    if (res.ok) {
      setStats(res.data)
      setError('')
    } else setError(res.error.code === 'NETWORK' ? res.error.message : 'โหลดกราฟไม่สำเร็จ')
  }, [days])

  useEffect(() => {
    reload()
  }, [reload])

  return { stats, error, reload }
}
