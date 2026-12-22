'use client'

// /admin dashboard (WA-16, Wireframes.md §2), Crestly "Today" layout: greeting tile with
// the mascot, stat tiles, then one "fall statistics" card that switches between falls per
// day and the day × time matrix (one 7/30/90-day period and house/bathroom filter for both);
// a matrix cell opens /admin/falls for that weekday and slot. Calibration status, bathroom
// status cards and the latest falls of every house. Reloads by itself on each new fall (SSE).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowRight,
  ChartColumn,
  FlaskConical,
  History,
  Home,
  PieChart as PieChartIcon,
  ShowerHead,
  Wifi,
} from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import { useBathroomOptions } from '@/components/bathrooms/useBathroomOptions'
import BathroomStatusGrid from '@/components/falls/BathroomStatusGrid'
import { CalibrationDonut, FallMatrix, FallsPerDayChart } from '@/components/falls/FallCharts'
import SimulateFallModal from '@/components/falls/SimulateFallModal'
import FallTable from '@/components/falls/FallTable'
import GreetingTile from '@/components/GreetingTile'
import { useHouseOptions } from '@/components/houses/useHouseOptions'
import Notice, { useNotice } from '@/components/Notice'
import Pagination from '@/components/Pagination'
import PeriodSwitch from '@/components/PeriodSwitch'
import StatTile from '@/components/StatTile'
import { apiRequest } from '@/lib/client-api'
import { MATRIX_DAYS } from '@/lib/validators/fall-event'
import { useList } from '@/lib/use-list'

const LATEST_PAGE_SIZE = 10
const VIEWS = /** @type {const} */ (['daily', 'matrix'])
const VIEW_LABELS = { daily: 'รายวัน', matrix: 'วัน × ช่วงเวลา' }

/**
 * @typedef {object} FallStats
 * @property {number} days
 * @property {string} from first Bangkok day of the period
 * @property {{ day: string, count: number }[]} series falls per day, last 90 days, oldest first
 * @property {number[][]} matrix 7 weekdays (Monday first) × 4 six-hour slots
 * @property {{ today: number, period: number, houses: number, bathrooms: number }} totals
 * @property {{ ok: number, due: number, never: number }} calibration
 * @property {import('@/components/falls/BathroomStatusGrid').BathroomStatus[]} bathrooms
 */

/** @param {{ userName: string, canSimulate?: boolean }} props */
export default function FallDashboard({ userName, canSimulate = false }) {
  const router = useRouter()
  const [simulating, setSimulating] = useState(false)
  const [notice, flash, closeNotice] = useNotice()
  // One period for the charts and the bathroom cards. 7 days is the scope's example
  // (WA-16: "e.g. the last 7 days").
  const [days, setDays] = useState(/** @type {number} */ (7))
  const [view, setView] = useState(/** @type {(typeof VIEWS)[number]} */ ('daily'))
  const [houseId, setHouseId] = useState('')
  const [bathroomId, setBathroomId] = useState('')
  const { houses } = useHouseOptions()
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

  const today = stats?.totals.today
  const series = stats?.series.slice(-days)
  const due = stats ? stats.calibration.due + stats.calibration.never : 0
  const firstName = userName.split(' ')[0]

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
      ? `วันนี้พบการล้ม ${today} ครั้ง กรุณาตรวจสอบผู้สูงอายุ`
      : `เฝ้าระวัง ${stats.totals.bathrooms} ห้องน้ำใน ${stats.totals.houses} บ้าน · วันนี้ยังไม่พบการล้ม${
          due ? ` · ${due} ห้องควรปรับเทียบใหม่หรือยังไม่ได้ปรับเทียบ` : ''
        }`

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">ภาพรวมระบบ</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            ยินดีต้อนรับกลับมา, {userName} · ติดตามเหตุการณ์การล้มแบบเรียลไทม์ทุกบ้าน
          </p>
        </div>
        {canSimulate && (
          <button
            type="button"
            onClick={() => setSimulating(true)}
            className="sedap-btn-outline h-11"
          >
            <FlaskConical className="size-4" /> จำลองการล้ม
          </button>
        )}
      </div>
      {canSimulate && (
        <>
          <Notice notice={notice} onClose={closeNotice} />
          <SimulateFallModal
            open={simulating}
            onClose={() => setSimulating(false)}
            onDone={(message) => {
              flash(message)
              reloadStats()
              latest.reload()
            }}
          />
        </>
      )}

      {statsError && (
        <p role="alert" className="rounded-2xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
          {statsError}
        </p>
      )}

      <div className="stagger space-y-5">
        {/* Greeting + stat tiles */}
        <div className="grid gap-5 xl:grid-cols-12">
          <GreetingTile
            className="xl:col-span-7"
            name={firstName}
            alert={Boolean(today)}
            status={status}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-5">
            <StatTile
              label="เหตุการณ์ล้มวันนี้"
              value={today}
              unit="ครั้ง"
              icon={AlertTriangle}
              tone="bg-danger/10 text-danger-strong"
              hot
            />
            <StatTile
              label="บ้านทั้งหมด"
              value={stats?.totals.houses}
              unit="หลัง"
              icon={Home}
              tone="bg-primary/15 text-primary-strong"
            />
            <StatTile
              label="ห้องน้ำทั้งหมด"
              value={stats?.totals.bathrooms}
              unit="ห้อง"
              icon={ShowerHead}
              tone="bg-accent/15 text-accent-strong"
            />
            <StatTile
              label="ควรปรับเทียบใหม่"
              value={stats?.calibration.due}
              unit="ห้อง"
              icon={Wifi}
              tone="bg-warning/20 text-warning-strong"
            />
          </div>
        </div>

        {/* One card for both fall charts: one period, one house/bathroom filter. Falls per
            day is the default view: it is the chart the project scope asks for (WA-16). */}
        <div className="grid gap-5 xl:grid-cols-12">
          <section className="sedap-card xl:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
                  <ChartColumn className="size-[18px] text-ink-subtle" />
                  สถิติการล้ม
                </h2>
                <p className="mt-0.5 text-sm text-ink-subtle">
                  ย้อนหลัง {days} วัน รวม{' '}
                  <span className="font-semibold text-ink">{stats?.totals.period ?? '—'}</span> ครั้ง
                </p>
              </div>
              <PeriodSwitch
                value={days}
                options={MATRIX_DAYS}
                onChange={setDays}
                label="ช่วงเวลาของสถิติการล้ม"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-line pb-4">
              <PeriodSwitch
                value={view}
                options={VIEWS}
                onChange={setView}
                label="รูปแบบการแสดงผล"
                format={(v) => VIEW_LABELS[v]}
              />
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <select
                  value={houseId}
                  onChange={(e) => {
                    setHouseId(e.target.value)
                    setBathroomId('')
                  }}
                  className="sedap-input h-10 w-auto py-0 text-sm"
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
                    className="sedap-input h-10 w-auto py-0 text-sm"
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

            <div className="mt-4">
              {!stats || !series ? (
                <div className="h-[24rem] animate-pulse rounded-2xl bg-subtle" />
              ) : view === 'daily' ? (
                <FallsPerDayChart series={series} />
              ) : (
                <FallMatrix matrix={stats.matrix} onSelect={openCell} />
              )}
            </div>
          </section>
          <section className="sedap-card flex flex-col xl:col-span-4">
            <h2 className="mb-5 flex items-center gap-2 font-brand text-base font-bold text-ink">
              <PieChartIcon className="size-[18px] text-ink-subtle" />
              สถานะการปรับเทียบ
            </h2>
            <div className="flex flex-1 items-center justify-center">
              {stats ? (
                <CalibrationDonut calibration={stats.calibration} />
              ) : (
                <div className="mx-auto size-44 animate-pulse rounded-full bg-subtle" />
              )}
            </div>
          </section>
        </div>

        <BathroomStatusGrid bathrooms={stats?.bathrooms} days={days} />

        {/* Latest falls */}
        <section className="sedap-card p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 sm:pt-5">
            <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
              <History className="size-[18px] text-ink-subtle" />
              เหตุการณ์การล้มล่าสุด (ทุกบ้าน)
            </h2>
            <Link href="/admin/falls" className="sedap-btn-outline group h-10">
              ดูประวัติทั้งหมด
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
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
        </section>
      </div>
    </div>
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
