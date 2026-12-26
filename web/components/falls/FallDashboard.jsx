'use client'

// /admin dashboard (WA-16, Wireframes.md §2), "Night Hub" layout. Left: the picture of the
// chosen bathroom and the table of bathrooms (choosing a row changes the picture). Right:
// the calibration dial, falls, Wi-Fi signal and Tx/Rx of that bathroom (the device cards are
// mock data) and shortcuts. Below: falls per day and the day × time matrix, each with its
// own 7/14/30-day period and one house/bathroom filter for both (a matrix cell opens
// /admin/falls for that weekday and slot), the latest falls of every house and calibration
// status. A new fall (SSE) reloads everything and shows its bathroom.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  Bath,
  Building2,
  Clock,
  FileUp,
  History,
  Link2,
  ShieldCheck,
  Target,
  Wifi,
  Zap,
} from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import { useBathroomOptions } from '@/components/bathrooms/useBathroomOptions'
import BathroomFormModal from '@/components/bathrooms/BathroomFormModal'
import { DevicesCard, LiveHz, SignalCard } from '@/components/bathrooms/DeviceCards'
import { useDeviceTick } from '@/components/bathrooms/DeviceStatus'
import DeviceStatusModal from '@/components/bathrooms/DeviceStatusModal'
import {
  CalibrationDonut,
  FallMatrix,
  FallsPerDayChart,
  trendText,
} from '@/components/falls/FallCharts'
import SimulateFallModal from '@/components/falls/SimulateFallModal'
import FallTable from '@/components/falls/FallTable'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import Card from '@/components/hub/Card'
import Dial from '@/components/hub/Dial'
import FallsSpark from '@/components/hub/FallsSpark'
import HubHero, { HeroChip } from '@/components/hub/HubHero'
import RoomTable from '@/components/hub/RoomTable'
import SideCard, { SideTile } from '@/components/hub/SideCard'
import Notice, { useNotice } from '@/components/Notice'
import Pagination from '@/components/Pagination'
import PeriodSwitch from '@/components/PeriodSwitch'
import { apiRequest } from '@/lib/client-api'
import { formatAgo } from '@/lib/fall-display'
import { daysBetween, newestFallFirst, toneOf, TONES } from '@/lib/fall-tone'
import { formatDate } from '@/lib/format'
import { getDevice, statusOf } from '@/lib/mock-devices'
import { MATRIX_DAYS } from '@/lib/validators/fall-event'
import { useList } from '@/lib/use-list'
import { useNow } from '@/lib/use-now'

// The project scope asks for at least the latest 10 falls (WA-16)
const LATEST_PAGE_SIZE = 10
// Bathrooms in the dashboard table; the rest are on /admin/bathrooms
const ROOMS_SHOWN = 8

/** @typedef {import('@/lib/bathrooms').BathroomItem} BathroomItem */

/**
 * @typedef {object} BathroomStatus
 * @property {number} id
 * @property {string} name
 * @property {{ id: number, name: string }} house
 * @property {import('@/lib/bathrooms').Calibration} calibration
 * @property {string | null} lastFallAt
 * @property {number} fallsInPeriod
 */

/**
 * @typedef {object} FallStats
 * @property {number} days
 * @property {string} from first Bangkok day of the period
 * @property {{ day: string, count: number }[]} series falls per day, last 30 days, oldest first
 * @property {{ day: string, count: number }[]} earlier the 30 days before those
 * @property {number[][]} matrix 7 weekdays (Monday first) × 4 six-hour slots
 * @property {{ today: number, period: number, houses: number, bathrooms: number }} totals
 * @property {{ ok: number, due: number, never: number }} calibration
 * @property {BathroomStatus[]} bathrooms
 */

/** @param {{ userName: string, canSimulate?: boolean }} props */
export default function FallDashboard({ userName, canSimulate = false }) {
  const router = useRouter()
  const [simulating, setSimulating] = useState(false)
  const [notice, flash, closeNotice] = useNotice()
  // The matrix and the table of bathrooms count this many days (the API does the counting) …
  const [days, setDays] = useState(/** @type {number} */ (30))
  // … and the falls-per-day charts show this many: they already have all the days
  const [trendDays, setTrendDays] = useState(/** @type {number} */ (30))
  const [houseId, setHouseId] = useState('')
  const [bathroomId, setBathroomId] = useState('')
  const { houses } = useHouseOptions()
  // The bathrooms again with Rx MAC and baseline: the form and the 3D window need them
  const details = useList('/api/bathrooms', { page: 1, pageSize: 100 }, 'โหลดรายการห้องน้ำไม่สำเร็จ')
  /** @type {BathroomItem[]} */
  const detailItems = details.data.items
  const [tableHouse, setTableHouse] = useState('')
  const [selectedId, setSelectedId] = useState(/** @type {number | null} */ (null))
  /** @type {[{ mode: 'create' } | { mode: 'edit', bathroom: BathroomItem } | null, Function]} */
  const [form, setForm] = useState(null)
  const [deviceId, setDeviceId] = useState(/** @type {number | null} */ (null))
  const now = useNow() ?? new Date()
  const bathrooms = useBathroomOptions(houseId)
  const [page, setPage] = useState(1)
  const { stats, statsError, reloadStats } = useFallStats(days, houseId, bathroomId)
  const latest = useList(
    '/api/fall-events',
    { page, pageSize: LATEST_PAGE_SIZE },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])

  useOnFall(() => {
    reloadStats()
    latest.reload()
  })

  // A new fall brings its bathroom into the picture
  const newestAlert = alerts[0]
  useEffect(() => {
    if (newestAlert) setSelectedId(newestAlert.bathroom.id)
  }, [newestAlert])

  const rooms = useMemo(
    () =>
      newestFallFirst(stats?.bathrooms ?? []).filter(
        (b) => !tableHouse || b.house.id === Number(tableHouse)
      ),
    [stats, tableHouse]
  )
  const room = rooms.find((b) => b.id === selectedId) ?? rooms[0] ?? null
  const roomDetail = detailItems.find((b) => b.id === room?.id) ?? null

  /** @param {1 | -1} step */
  function stepRoom(step) {
    const i = rooms.findIndex((b) => b.id === room?.id)
    setSelectedId(rooms[(i + step + rooms.length) % rooms.length].id)
  }

  const today = stats?.totals.today
  const series = stats && [...stats.earlier, ...stats.series]
  const due = stats ? stats.calibration.due + stats.calibration.never : 0

  /** @param {import('@/lib/fall-matrix').MatrixCell} cell */
  function openCell(cell) {
    if (!stats) return
    const q = new URLSearchParams({
      weekday: String(cell.weekday),
      slot: String(cell.slot),
      from: stats.from,
    })
    if (houseId) q.set('houseId', houseId)
    if (bathroomId) q.set('bathroomId', bathroomId)
    router.push(`/admin/falls?${q}`)
  }
  const status = !stats
    ? 'กำลังโหลดสถานะระบบ…'
    : today
      ? `พบการล้มวันนี้ ${today} ครั้ง`
      : 'วันนี้ยังไม่พบการล้ม'

  const tone = room ? toneOf(room, now) : 'calm'
  const lastFall = (/** @type {BathroomStatus} */ b) =>
    b.lastFallAt ? formatAgo(b.lastFallAt, now) : 'ยังไม่เคย'
  const chartScope =
    bathrooms.find((b) => String(b.id) === bathroomId)?.name ??
    houses.find((h) => String(h.id) === houseId)?.name

  return (
    <>
      <Notice notice={notice} onClose={closeNotice} />
      {canSimulate && (
        <SimulateFallModal
          open={simulating}
          onClose={() => setSimulating(false)}
          onDone={(message) => {
            flash(message)
            reloadStats()
            latest.reload()
          }}
        />
      )}
      <BathroomFormModal
        state={form}
        houses={houses}
        onClose={() => setForm(null)}
        onSaved={(_, message) => {
          setForm(null)
          flash(message)
          reloadStats()
          details.reload()
        }}
        onError={(message) => flash(message, 'error')}
      />
      <DeviceStatusModal
        bathroom={detailItems.find((b) => b.id === deviceId) ?? null}
        bathrooms={detailItems}
        onSelect={setDeviceId}
        onClose={() => setDeviceId(null)}
      />

      <div className="hub-dash">
        <div className="hub-left">
          <DashboardHero
            name={userName}
            note="ภาพรวมการเฝ้าระวังทุกบ้านวันนี้"
            status={statsError || status}
            statusNote={stats ? (due ? `${due} ห้องต้องปรับเทียบ` : 'ทุกห้องปรับเทียบแล้ว') : undefined}
            tone={!stats ? 'wait' : today ? 'bad' : 'ok'}
            room={room}
            alert={tone === 'recent'}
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
                  <HeroChip icon={Building2}>{room.house.name}</HeroChip>
                  <HeroChip icon={Wifi}>
                    <LiveHz bathroomId={room.id} />
                  </HeroChip>
                  <HeroChip icon={Clock}>ล้มล่าสุด {lastFall(room)}</HeroChip>
                </>
              )
            }
          />

          <RoomTable
            title="ห้องน้ำทั้งหมด"
            count={
              stats
                ? tableHouse
                  ? `${rooms.length} ห้อง`
                  : `${rooms.length} ห้อง ใน ${stats.totals.houses} บ้าน`
                : undefined
            }
            tools={
              <div className="flex flex-wrap items-center gap-2">
                {rooms.length > ROOMS_SHOWN && (
                  <Link href="/admin/bathrooms" className="sedap-btn-outline h-10">
                    ดูทั้งหมด
                  </Link>
                )}
                <select
                  value={tableHouse}
                  onChange={(e) => setTableHouse(e.target.value)}
                  className="sedap-input h-10 w-auto"
                  aria-label="กรองห้องน้ำตามบ้าน"
                >
                  <option value="">ทุกบ้าน</option>
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
            }
            headers={['สัญญาณ (จำลอง)', 'ล้มล่าสุด', `ใน ${days} วัน`]}
            actionHeader="อุปกรณ์"
            rows={
              stats
                ? rooms.slice(0, ROOMS_SHOWN).map((b) => ({
                    id: b.id,
                    name: b.name,
                    sub: b.house.name,
                    tone: toneOf(b, now),
                    cells: [
                      <LiveHz key="hz" bathroomId={b.id} />,
                      lastFall(b),
                      `${b.fallsInPeriod} ครั้ง`,
                    ],
                    action: (
                      <button
                        type="button"
                        onClick={() => setDeviceId(b.id)}
                        disabled={!detailItems.some((d) => d.id === b.id)}
                        className="sedap-btn-outline h-9 px-3"
                        aria-label={`ดูสถานะอุปกรณ์ ${b.name}`}
                      >
                        ดูสถานะ
                      </button>
                    ),
                  }))
                : undefined
            }
            empty={
              tableHouse ? (
                'บ้านนี้ยังไม่มีห้องน้ำ'
              ) : (
                <>
                  ยังไม่มีห้องน้ำในระบบ{' '}
                  <Link
                    href="/admin/bathrooms"
                    className="font-semibold text-primary-strong hover:underline"
                  >
                    เพิ่มห้องน้ำ
                  </Link>
                </>
              )
            }
            selectedId={room?.id ?? null}
            onSelect={setSelectedId}
          />
        </div>

        <aside className="hub-right stagger" aria-label="รายละเอียดห้องน้ำที่เลือก">
          <CalibrationCard
            room={room}
            detail={roomDetail}
            now={now}
            loading={!stats}
            onBaseline={() => roomDetail && setForm({ mode: 'edit', bathroom: roomDetail })}
          />
          <FallsSpark
            title={`การล้ม${chartScope ? ` ${chartScope}` : 'ทุกบ้าน'}`}
            series={series || undefined}
            days={trendDays}
            onDays={setTrendDays}
          />
          {room && <SignalCard bathroomId={room.id} />}
          {room && (
            <DevicesCard
              bathroomId={room.id}
              onOpen={roomDetail ? () => setDeviceId(room.id) : undefined}
            />
          )}
          <SideCard title="ทางลัด">
            <div className="grid grid-cols-3 gap-2">
              {canSimulate ? (
                <SideTile icon={Zap} title="จำลองการล้ม" onClick={() => setSimulating(true)} on />
              ) : (
                <SideTile icon={History} title="ประวัติการล้ม" href="/admin/falls" on />
              )}
              <SideTile
                icon={Bath}
                title="เพิ่มห้องน้ำ"
                onClick={() => setForm({ mode: 'create' })}
                disabled={houses.length === 0}
                hint={houses.length === 0 ? 'ต้องเพิ่มบ้านก่อน' : undefined}
              />
              <SideTile
                icon={Link2}
                title={
                  <>
                    จับคู่
                    <br />
                    ผู้ใช้
                  </>
                }
                href="/admin/watchers"
              />
            </div>
          </SideCard>
        </aside>
      </div>

      <div className="hub-more">
        {statsError && (
          <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
            {statsError}
          </p>
        )}
        <div className="hub-more-head">
          <h2>สถิติการล้ม</h2>
          <div className="flex flex-wrap gap-2">
            <select
              value={houseId}
              onChange={(e) => {
                setHouseId(e.target.value)
                setBathroomId('')
              }}
              className="sedap-input w-auto"
              aria-label="กรองสถิติตามบ้าน"
            >
              <option value="">ทุกบ้าน</option>
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            {houseId && (
              <select
                value={bathroomId}
                onChange={(e) => setBathroomId(e.target.value)}
                className="sedap-input w-auto"
                aria-label="กรองสถิติตามห้องน้ำ"
              >
                <option value="">ทุกห้องน้ำ</option>
                {bathrooms.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="hub-pair">
          {/* The chart the project scope asks for (WA-16) */}
          <Card
            title="จำนวนการล้มรายวัน"
            sub={series ? trendText(series, trendDays) : 'กำลังโหลด…'}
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
              <div className="h-64 animate-pulse rounded-xl bg-subtle" />
            )}
          </Card>
          <Card
            title="การล้มตามวันและช่วงเวลา"
            sub={`รวม ${stats?.totals.period ?? '–'} ครั้ง กดช่องเพื่อดูเหตุการณ์ในช่วงนั้น`}
            tools={
              <PeriodSwitch
                value={days}
                options={MATRIX_DAYS}
                onChange={setDays}
                label="ช่วงเวลาของตารางวันและเวลา"
              />
            }
          >
            {stats ? (
              <FallMatrix matrix={stats.matrix} onSelect={openCell} />
            ) : (
              <div className="h-64 animate-pulse rounded-xl bg-subtle" />
            )}
          </Card>
        </div>

        <div className="hub-pair hub-pair-side">
          <Card
            title="เหตุการณ์การล้มล่าสุด"
            tools={
              <Link href="/admin/falls" className="sedap-btn-outline h-10">
                ดูประวัติทั้งหมด
              </Link>
            }
          >
            <FallTable
              items={latest.data.items}
              loading={latest.loading}
              error={latest.error}
              emptyText="ยังไม่มีเหตุการณ์การล้ม"
              newIds={newIds}
            />
            <Pagination
              page={page}
              pageSize={LATEST_PAGE_SIZE}
              total={latest.data.total}
              unit="เหตุการณ์"
              disabled={latest.loading}
              onPage={setPage}
            />
          </Card>
          <Card
            title="สถานะการปรับเทียบ"
            tools={
              <Link href="/admin/bathrooms" className="sedap-btn-outline h-10">
                จัดการ
              </Link>
            }
          >
            {stats ? (
              <CalibrationDonut calibration={stats.calibration} />
            ) : (
              <div className="mx-auto size-40 animate-pulse rounded-full bg-subtle" />
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

/**
 * HubHero with the signal line in the colour of the (mock) Tx/Rx link. Its own component,
 * so the check every second does not draw the whole dashboard again.
 * @param {Omit<React.ComponentProps<typeof HubHero>, 'beam'>} props
 */
function DashboardHero(props) {
  useDeviceTick(1000)
  const link = props.room ? statusOf(getDevice(props.room.id)).link : 'unknown'
  return <HubHero {...props} beam={link === 'unknown' ? null : link} />
}

/**
 * Days until the chosen bathroom needs a new baseline (WA-11), and the button to upload one
 * @param {{
 *   room: BathroomStatus | null,
 *   detail: BathroomItem | null,
 *   now: Date,
 *   loading: boolean,
 *   onBaseline: () => void,
 * }} props
 */
function CalibrationCard({ room, detail, now, loading, onBaseline }) {
  const calibration = room?.calibration
  const dueAt = calibration?.dueAt ?? null
  const last = detail?.lastCalibratedAt ?? null
  const late = calibration?.status === 'due'
  const left = dueAt ? daysBetween(now, new Date(dueAt)) : null
  const whole = dueAt && last ? Math.max(1, daysBetween(last, new Date(dueAt))) : null
  return (
    <SideCard title="รอบปรับเทียบ" note={room?.name}>
      <Dial
        value={loading ? undefined : left === null ? null : Math.abs(left)}
        unit="วัน"
        note={
          loading
            ? 'กำลังโหลด…'
            : !room
              ? 'ยังไม่มีห้องน้ำ'
              : left === null
                ? 'ยังไม่ได้ปรับเทียบ'
                : late
                  ? 'เกินกำหนดแล้ว'
                  : 'ก่อนปรับเทียบใหม่'
        }
        part={left === null ? 0 : late ? 1 : whole ? left / whole : 0}
        late={late}
      />
      <div className="grid grid-cols-2 gap-2">
        <SideTile icon={Target} title={last ? formatDate(last) : 'ยังไม่มี'} note="ปรับเทียบล่าสุด" />
        <SideTile
          icon={FileUp}
          title="Baseline"
          note={detail?.currentBaseline ? 'อัปโหลดใหม่' : 'อัปโหลดไฟล์'}
          onClick={onBaseline}
          disabled={!detail}
        />
      </div>
    </SideCard>
  )
}

/**
 * GET /api/stats/falls for the chosen period (and house/bathroom for the chart).
 * Only the newest request may set state.
 * @param {number} days
 * @param {string} houseId
 * @param {string} bathroomId
 */
function useFallStats(days, houseId, bathroomId) {
  const [stats, setStats] = useState(/** @type {FallStats | null} */ (null))
  const [statsError, setStatsError] = useState('')
  const requestId = useRef(0)

  const reloadStats = useCallback(async () => {
    const id = ++requestId.current
    const q = new URLSearchParams({ days: String(days) })
    if (houseId) q.set('houseId', houseId)
    if (bathroomId) q.set('bathroomId', bathroomId)
    const res = await apiRequest(`/api/stats/falls?${q}`)
    if (id !== requestId.current) return
    if (res.ok) {
      setStats(res.data)
      setStatsError('')
    } else setStatsError(res.error.code === 'NETWORK' ? res.error.message : 'โหลดสถิติไม่สำเร็จ')
  }, [days, houseId, bathroomId])

  useEffect(() => {
    reloadStats()
  }, [reloadStats])

  return { stats, statsError, reloadStats }
}
