'use client'

// /home (WU-2, Wireframes.md §8): the user's house, how many bathrooms they watch,
// family in the same house, the day × time matrix of the house's falls (7/14/30 days, false alarms left out),
// and the latest falls of the house with their heatmaps. Tapping a matrix cell narrows
// the table to that weekday and time slot. New falls arrive over SSE and reload both.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, Clock, Grid3x3, History, Info, ShowerHead, Users, X } from 'lucide-react'
import { FallMatrix } from '@/components/falls/FallCharts'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import Pagination from '@/components/Pagination'
import PeriodSwitch from '@/components/PeriodSwitch'
import GreetingTile from '@/components/GreetingTile'
import StatTile from '@/components/StatTile'
import { apiRequest } from '@/lib/client-api'
import { cellLabel } from '@/lib/fall-matrix'
import { useList } from '@/lib/use-list'
import { useMyHouse } from '@/lib/use-my-house'
import { MATRIX_DAYS } from '@/lib/validators/fall-event'

const PAGE_SIZE = 10

/** Today's date in Bangkok, "YYYY-MM-DD" */
const bangkokToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())

/** @param {{ userName?: string }} props */
export default function UserHome({ userName = '' }) {
  const { data: me, error: meError } = useMyHouse()
  const [page, setPage] = useState(1)
  const [matrixDays, setMatrixDays] = useState(/** @type {number} */ (30))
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
  const [today] = useState(bangkokToday)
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
  const alertsOn = me?.watches.filter((w) => w.alertsEnabled).length ?? 0
  const todayCount = todayFalls.data.total
  const firstName = userName.split(' ')[0] || 'คุณ'
  const status = !me
    ? 'กำลังโหลดข้อมูลบ้าน…'
    : todayCount > 0
      ? `วันนี้พบการล้มในบ้าน ${todayCount} ครั้ง กรุณาตรวจสอบผู้สูงอายุ`
      : me.house
        ? `${me.house.name} · ติดตาม ${me.watches.length} ห้องน้ำ · วันนี้ยังไม่พบการล้ม`
        : 'ยังไม่ได้เชื่อมกับบ้าน'

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-brand text-2xl font-bold text-ink sm:text-3xl">
          {me?.house?.name ?? 'บ้านของฉัน'}
        </h1>
        <p className="mt-1 text-sm text-ink-subtle">
          {me?.house?.address ?? 'ภาพรวมห้องน้ำที่ติดตามและเหตุการณ์การล้มล่าสุด'}
        </p>
      </div>

      {meError && (
        <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
          {meError}
        </p>
      )}

      {noHouse && (
        <div className="flex items-start gap-3 rounded-xl bg-info/15 p-4 text-sm text-info">
          <Info className="mt-0.5 size-5 shrink-0" />
          บัญชีของคุณยังไม่ได้เชื่อมกับบ้าน กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่บ้านและห้องน้ำที่ต้องการติดตาม
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        <GreetingTile
          className="xl:col-span-7"
          name={firstName}
          alert={todayCount > 0}
          status={status}
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-5 xl:grid-cols-1">
          <StatTile
            label={
              me && me.bathroomCount > 0
                ? `ห้องน้ำที่ติดตาม (จาก ${me.bathroomCount} ห้องในบ้าน)`
                : 'ห้องน้ำที่ติดตาม'
            }
            value={me ? me.watches.length : undefined}
            unit="ห้อง"
            icon={ShowerHead}
            tone="bg-accent/15 text-accent-strong"
          >
            {me && me.watches.length > 0 && (
              <Link
                href="/home/alerts"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
              >
                <Bell className="size-3.5" />
                เปิดแจ้งเตือน {alertsOn} ห้อง
              </Link>
            )}
          </StatTile>
          <StatTile
            label="สมาชิกในบ้านเดียวกัน"
            value={me ? me.members.length : undefined}
            unit="คน"
            icon={Users}
            tone="bg-primary/15 text-primary-strong"
          >
            {me && me.members.length > 0 && (
              <p className="mt-1 truncate text-xs text-ink-subtle">
                {me.members.map((m) => m.fullName).join(', ')}
              </p>
            )}
          </StatTile>
        </div>
      </div>

      {!noHouse && (
        <section className="sedap-card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
                <Grid3x3 className="size-[18px] text-ink-subtle" />
                การล้มตามวันและช่วงเวลา
              </h2>
              <p className="mt-0.5 text-sm text-ink-subtle">
                ย้อนหลัง {matrixDays} วัน รวม{' '}
                <span className="font-semibold text-ink">{matrix?.total ?? '—'}</span> ครั้ง
              </p>
            </div>
            <PeriodSwitch value={matrixDays} options={MATRIX_DAYS} onChange={changeMatrixDays} />
          </div>
          {matrixError ? (
            <p
              role="alert"
              className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong"
            >
              {matrixError}
            </p>
          ) : matrix ? (
            <FallMatrix matrix={matrix.matrix} onSelect={pickCell} selected={cell} />
          ) : (
            <div className="h-64 animate-pulse rounded-2xl bg-subtle" />
          )}
        </section>
      )}

      <section ref={tableRef} className="sedap-card scroll-mt-24 p-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 sm:px-6">
          <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
            <History className="size-[18px] text-ink-subtle" />
            การล้มล่าสุดในบ้านของคุณ
          </h2>
          {cell && (
            <span className="inline-flex items-center gap-2 rounded-full bg-danger/10 py-1 pl-3 pr-1 text-sm font-medium text-danger-strong">
              <Clock className="size-4" />
              เฉพาะ{cellLabel(cell)}
              <button
                type="button"
                onClick={() => {
                  setCell(null)
                  setPage(1)
                }}
                className="grid size-6 place-items-center rounded-full hover:bg-danger/15"
                title="แสดงทั้งหมด"
                aria-label="แสดงทั้งหมด"
              >
                <X className="size-3.5" />
              </button>
            </span>
          )}
        </div>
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
      </section>
    </div>
  )
}

/**
 * GET /api/me/stats/falls: the matrix of the user's house. Only the newest request
 * may set state.
 * @param {number} days
 */
function useMyMatrix(days) {
  const [stats, setStats] = useState(
    /** @type {{ days: number, from: string, matrix: number[][], total: number } | null} */ (null)
  )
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
