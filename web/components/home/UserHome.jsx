'use client'

// /home (WU-2, Wireframes.md §8): the user's house, how many bathrooms they watch,
// family in the same house, and the latest falls of the house with their heatmaps.
// New falls arrive over SSE and reload the table.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Bell, History, Info, ShowerHead, Users } from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import Pagination from '@/components/Pagination'
import GreetingTile from '@/components/GreetingTile'
import StatTile from '@/components/StatTile'
import { useList } from '@/lib/use-list'
import { useMyHouse } from '@/lib/use-my-house'

const PAGE_SIZE = 10

/** Today's date in Bangkok, "YYYY-MM-DD" */
const bangkokToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())

/** @param {{ userName?: string }} props */
export default function UserHome({ userName = '' }) {
  const { data: me, error: meError } = useMyHouse()
  const [page, setPage] = useState(1)
  const falls = useList(
    '/api/fall-events',
    { page, pageSize: PAGE_SIZE },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])
  // Falls in my house today: only the total is used (pageSize 1)
  const [today] = useState(bangkokToday)
  const todayFalls = useList(
    '/api/fall-events',
    { page: 1, pageSize: 1, from: today, to: today },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  useOnFall(() => {
    falls.reload()
    todayFalls.reload()
  })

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
        <div className="grid gap-4 sm:grid-cols-2 xl:col-span-5 xl:grid-cols-1">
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

      <section className="sedap-card p-0">
        <div className="p-4 sm:px-6">
          <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
            <History className="size-[18px] text-ink-subtle" />
            การล้มล่าสุดในบ้านของคุณ
          </h2>
        </div>
        <FallTable
          items={falls.data.items}
          loading={falls.loading}
          error={falls.error}
          emptyText="ยังไม่มีเหตุการณ์การล้มในบ้านของคุณ"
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
