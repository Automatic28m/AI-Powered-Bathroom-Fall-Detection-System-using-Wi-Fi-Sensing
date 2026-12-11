'use client'

// /admin dashboard (WA-16, Wireframes.md §2): stat cards, falls per day, calibration
// status, and the latest falls of every house. Reloads by itself on each new fall (SSE).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Building2, CalendarDays, Home, ShowerHead } from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import BathroomStatusGrid from '@/components/falls/BathroomStatusGrid'
import { CalibrationDonut, FallsPerDayChart } from '@/components/falls/FallCharts'
import FallTable from '@/components/falls/FallTable'
import Pagination from '@/components/Pagination'
import { apiRequest } from '@/lib/client-api'
import { useList } from '@/lib/use-list'

const LATEST_PAGE_SIZE = 10
const PERIODS = [7, 14, 30]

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

  const cards = [
    {
      label: 'เหตุการณ์ล้มวันนี้',
      value: stats?.totals.today,
      unit: 'ครั้ง',
      icon: AlertTriangle,
      tone: 'bg-danger/15 text-danger-strong',
      valueTone: 'text-danger-strong',
    },
    {
      label: 'บ้านทั้งหมด',
      value: stats?.totals.houses,
      unit: 'หลัง',
      icon: Home,
      tone: 'bg-primary/15 text-primary-strong',
    },
    {
      label: 'ห้องน้ำทั้งหมด',
      value: stats?.totals.bathrooms,
      unit: 'ห้อง',
      icon: ShowerHead,
      tone: 'bg-info/15 text-info',
    },
    {
      label: 'ควรปรับเทียบใหม่',
      value: stats?.calibration.due,
      unit: 'ห้อง',
      icon: Building2,
      tone: 'bg-warning/15 text-warning-strong',
      valueTone: 'text-warning-strong',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink sm:text-3xl">ภาพรวมระบบ</h1>
          <p className="mt-1 text-sm text-ink-subtle">
            ยินดีต้อนรับกลับมา, {userName} · ติดตามเหตุการณ์การล้มแบบเรียลไทม์ทุกบ้าน
          </p>
        </div>
        <label className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2 shadow-card">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-info/15 text-info">
            <CalendarDays className="size-5" />
          </span>
          <span className="sr-only">ช่วงเวลาของกราฟ</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="bg-transparent pr-2 text-sm font-semibold text-ink focus:outline-none"
          >
            {PERIODS.map((d) => (
              <option key={d} value={d}>
                {d} วันล่าสุด
              </option>
            ))}
          </select>
        </label>
      </div>

      {statsError && (
        <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
          {statsError}
        </p>
      )}

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="sedap-card p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-ink-subtle">{card.label}</p>
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="size-5" />
                </span>
              </div>
              <p className="mt-2 flex items-baseline gap-2">
                <span
                  className={`font-brand text-4xl font-bold leading-none ${card.valueTone ?? 'text-ink'}`}
                >
                  {card.value ?? '—'}
                </span>
                <span className="text-xs text-ink-subtle">{card.unit}</span>
              </p>
            </div>
          )
        })}
      </div>

      {/* Charts */}
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <section className="sedap-card">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-ink">กราฟเหตุการณ์ล้ม {days} วัน</h2>
            <p className="text-sm text-ink-subtle">
              รวม{' '}
              <span className="font-semibold text-ink-muted">{stats?.totals.period ?? '—'}</span>{' '}
              ครั้ง
            </p>
          </div>
          {stats ? (
            <FallsPerDayChart series={stats.series} />
          ) : (
            <div className="h-64 animate-pulse rounded-xl bg-subtle" />
          )}
        </section>
        <section className="sedap-card">
          <h2 className="mb-6 text-base font-bold text-ink">สถานะการปรับเทียบ</h2>
          {stats ? (
            <CalibrationDonut calibration={stats.calibration} />
          ) : (
            <div className="mx-auto size-48 animate-pulse rounded-full bg-subtle" />
          )}
        </section>
      </div>

      <BathroomStatusGrid bathrooms={stats?.bathrooms} days={days} />

      {/* Latest falls */}
      <section className="sedap-card p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
          <h2 className="text-base font-bold text-ink">เหตุการณ์การล้มล่าสุด (ทุกบ้าน)</h2>
          <Link href="/admin/falls" className="sedap-btn-outline h-10">
            ดูประวัติทั้งหมด
            <ArrowRight className="size-4" />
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
