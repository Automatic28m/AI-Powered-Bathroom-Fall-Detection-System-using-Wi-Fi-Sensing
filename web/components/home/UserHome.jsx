'use client'

// /home (WU-2, Wireframes.md §8): the user's house, how many bathrooms they watch,
// family in the same house, and the latest falls of the house with their heatmaps.
// New falls arrive over SSE and reload the table.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Bell, Info, ShowerHead, Users } from 'lucide-react'
import { useFallAlerts, useOnFall } from '@/components/falls/FallAlertsProvider'
import FallTable from '@/components/falls/FallTable'
import Pagination from '@/components/Pagination'
import { useList } from '@/lib/use-list'
import { useMyHouse } from '@/lib/use-my-house'

const PAGE_SIZE = 10

export default function UserHome() {
  const { data: me, error: meError } = useMyHouse()
  const [page, setPage] = useState(1)
  const falls = useList(
    '/api/fall-events',
    { page, pageSize: PAGE_SIZE },
    'โหลดเหตุการณ์การล้มไม่สำเร็จ'
  )
  const { alerts } = useFallAlerts()
  const newIds = useMemo(() => new Set(alerts.map((a) => a.id)), [alerts])
  useOnFall(() => falls.reload())

  const noHouse = me !== null && me.house === null
  const alertsOn = me?.watches.filter((w) => w.alertsEnabled).length ?? 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#464255] sm:text-[2rem]">
          {me?.house?.name ?? 'บ้านของฉัน'}
        </h1>
        <p className="mt-1 text-sm text-[#a3a3a3]">
          {me?.house?.address ?? 'ภาพรวมห้องน้ำที่ติดตามและเหตุการณ์การล้มล่าสุด'}
        </p>
      </div>

      {meError && (
        <p role="alert" className="rounded-[14px] bg-[#ff5b5b]/15 px-4 py-3 text-sm text-[#e64545]">
          {meError}
        </p>
      )}

      {noHouse && (
        <div className="flex items-start gap-3 rounded-[14px] bg-[#2d9cdb]/15 p-4 text-sm text-[#2d9cdb]">
          <Info className="mt-0.5 size-5 shrink-0" />
          บัญชีของคุณยังไม่ได้เชื่อมกับบ้าน กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่บ้านและห้องน้ำที่ต้องการติดตาม
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="sedap-card flex items-center gap-5">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#00b074]/15 text-[#00b074]">
            <ShowerHead className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="text-3xl font-bold leading-none text-[#464255]">
              {me ? me.watches.length : '—'}
              {me && me.bathroomCount > 0 && (
                <span className="text-base font-medium text-[#a3a3a3]"> / {me.bathroomCount}</span>
              )}
            </p>
            <p className="mt-2 text-sm text-[#464255]">ห้องน้ำที่ติดตาม</p>
            {me && me.watches.length > 0 && (
              <Link
                href="/home/alerts"
                className="mt-1 inline-flex items-center gap-1 text-xs text-[#00b074] hover:underline"
              >
                <Bell className="size-3.5" />
                เปิดแจ้งเตือน {alertsOn} ห้อง
              </Link>
            )}
          </div>
        </div>

        <div className="sedap-card flex items-center gap-5">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#2d9cdb]/15 text-[#2d9cdb]">
            <Users className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="text-3xl font-bold leading-none text-[#464255]">
              {me ? me.members.length : '—'}
            </p>
            <p className="mt-2 text-sm text-[#464255]">สมาชิกในบ้านเดียวกัน</p>
            {me && me.members.length > 0 && (
              <p className="mt-1 truncate text-xs text-[#a3a3a3]">
                {me.members.map((m) => m.fullName).join(', ')}
              </p>
            )}
          </div>
        </div>
      </div>

      <section className="sedap-card p-0">
        <div className="p-4 sm:px-6">
          <h2 className="text-lg font-bold text-[#464255]">การล้มล่าสุดในบ้านของคุณ</h2>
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
