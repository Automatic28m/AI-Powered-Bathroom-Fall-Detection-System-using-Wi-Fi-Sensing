'use client'

// /admin dashboard (WA-16, Wireframes.md §2), Crestly "Today" layout: greeting tile with
// the mascot, stat tiles, falls per day (7/14/30 days), calibration status, bathroom
// status cards and the latest falls of every house. Reloads by itself on each new fall (SSE).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  History,
  Home,
  PieChart as PieChartIcon,
  ShowerHead,
  Wifi,
} from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import BathroomStatusGrid from '@/components/falls/BathroomStatusGrid'
import { CalibrationDonut, FallsPerDayChart } from '@/components/falls/FallCharts'
import FallTable from '@/components/falls/FallTable'
import GreetingTile from '@/components/GreetingTile'
import Pagination from '@/components/Pagination'
import PeriodSwitch from '@/components/PeriodSwitch'
import StatTile from '@/components/StatTile'
import { apiRequest } from '@/lib/client-api'
import { STATS_DAYS } from '@/lib/validators/fall-event'
import { useList } from '@/lib/use-list'

const LATEST_PAGE_SIZE = 10
const PERIODS = STATS_DAYS

/**
 * @typedef {object} FallStats
 * @property {number} days
 * @property {{ day: string, count: number }[]} series
 * @property {{ today: number, period: number, houses: number, bathrooms: number }} totals
 * @property {{ ok: number, due: number, never: number }} calibration
 * @property {import('@/components/falls/BathroomStatusGrid').BathroomStatus[]} bathrooms
 */

/** @param {{ userName: string }} props */
export default function FallDashboard({ userName }) {
  const [days, setDays] = useState(7)
  const [page, setPage] = useState(1)
  const { stats, statsError, reloadStats } = useFallStats(days)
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
  const due = stats ? stats.calibration.due + stats.calibration.never : 0
  const firstName = userName.split(' ')[0]
  const status = !stats
    ? 'กำลังโหลดสถานะระบบ…'
    : today
      ? `วันนี้พบการล้ม ${today} ครั้ง กรุณาตรวจสอบผู้สูงอายุ`
      : `เฝ้าระวัง ${stats.totals.bathrooms} ห้องน้ำใน ${stats.totals.houses} บ้าน · วันนี้ยังไม่พบการล้ม${
          due ? ` · ${due} ห้องควรปรับเทียบใหม่หรือยังไม่ได้ปรับเทียบ` : ''
        }`

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">ภาพรวมระบบ</h1>
        <p className="mt-1 text-sm text-ink-subtle">
          ยินดีต้อนรับกลับมา, {userName} · ติดตามเหตุการณ์การล้มแบบเรียลไทม์ทุกบ้าน
        </p>
      </div>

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
          <div className="grid gap-4 sm:grid-cols-2 xl:col-span-5">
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

        {/* Charts */}
        <div className="grid gap-5 xl:grid-cols-12">
          <section className="sedap-card xl:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
                  <BarChart3 className="size-[18px] text-ink-subtle" />
                  กราฟเหตุการณ์การล้ม
                </h2>
                <p className="mt-0.5 text-sm text-ink-subtle">
                  ย้อนหลัง {days} วัน รวม{' '}
                  <span className="font-semibold text-ink">{stats?.totals.period ?? '—'}</span> ครั้ง
                </p>
              </div>
              <PeriodSwitch value={days} options={PERIODS} onChange={setDays} />
            </div>
            {stats ? (
              <FallsPerDayChart series={stats.series} />
            ) : (
              <div className="h-64 animate-pulse rounded-2xl bg-subtle" />
            )}
          </section>
          <section className="sedap-card xl:col-span-4">
            <h2 className="mb-5 flex items-center gap-2 font-brand text-base font-bold text-ink">
              <PieChartIcon className="size-[18px] text-ink-subtle" />
              สถานะการปรับเทียบ
            </h2>
            {stats ? (
              <CalibrationDonut calibration={stats.calibration} />
            ) : (
              <div className="mx-auto size-44 animate-pulse rounded-full bg-subtle" />
            )}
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
 * GET /api/stats/falls for the chosen period. Only the newest request may set state.
 * @param {number} days
 */
function useFallStats(days) {
  const [stats, setStats] = useState(/** @type {FallStats | null} */ (null))
  const [statsError, setStatsError] = useState('')
  const requestId = useRef(0)

  const reloadStats = useCallback(async () => {
    const id = ++requestId.current
    const res = await apiRequest(`/api/stats/falls?days=${days}`)
    if (id !== requestId.current) return
    if (res.ok) {
      setStats(res.data)
      setStatsError('')
    } else setStatsError(res.error.code === 'NETWORK' ? res.error.message : 'โหลดสถิติไม่สำเร็จ')
  }, [days])

  useEffect(() => {
    reloadStats()
  }, [reloadStats])

  return { stats, statsError, reloadStats }
}
