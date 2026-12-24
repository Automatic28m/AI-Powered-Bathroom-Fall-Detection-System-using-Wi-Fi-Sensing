'use client'

// /home/alerts (WU-3, WU-4, Wireframes.md §8): each bathroom the user watches with
// one switch for email alerts (lib/use-email-alerts.js), and the alarm sound of this device.
import Link from 'next/link'
import Card from '@/components/hub/Card'
import SoundSettings from '@/components/home/SoundSettings'
import PageHeader from '@/components/PageHeader'
import Switch from '@/components/Switch'
import Notice, { useNotice } from '@/components/Notice'
import { useEmailAlerts } from '@/lib/use-email-alerts'
import { useMyHouse } from '@/lib/use-my-house'

export default function AlertSettings() {
  const { data: me, setData, error } = useMyHouse()
  const [notice, flash, closeNotice] = useNotice()
  const { saving, toggle } = useEmailAlerts(setData, flash)

  return (
    <div className="hub-sheet">
      <PageHeader title="ตั้งค่าการแจ้งเตือน" subtitle="เลือกห้องน้ำที่รับอีเมล และตั้งเสียงเตือนบนอุปกรณ์นี้" />

      <Notice notice={notice} onClose={closeNotice} />
      {error && (
        <p role="alert" className="rounded-xl bg-danger/15 px-4 py-3 text-sm text-danger-strong">
          {error}
        </p>
      )}

      <div className="hub-pair !items-start">
        <Card
          title="อีเมลแจ้งเตือนรายห้อง"
          sub={
            <>
              ส่งไปที่อีเมลใน{' '}
              <Link href="/home/profile" className="text-accent-strong hover:underline">
                บัญชีของฉัน
              </Link>
            </>
          }
        >
          <ul className="hub-rows">
            {!me &&
              !error &&
              [0, 1].map((i) => (
                <li key={i} aria-hidden="true" className="h-16 animate-pulse">
                  <span className="h-3 w-1/3 rounded-full bg-subtle" />
                </li>
              ))}
            {me && me.watches.length === 0 && (
              <li className="text-ink-subtle">คุณยังไม่ได้ติดตามห้องน้ำใด กรุณาติดต่อผู้ดูแลระบบเพื่อจับคู่ห้องน้ำ</li>
            )}
            {me?.watches.map((w) => (
              <li key={w.bathroom.id}>
                <div className="min-w-0 flex-1">
                  <b>{w.bathroom.name}</b>
                  <span>{w.alertsEnabled ? 'รับอีเมลเมื่อพบการล้ม' : 'ปิดอยู่ จะไม่ได้รับอีเมลของห้องนี้'}</span>
                </div>
                <Switch
                  on={w.alertsEnabled}
                  label={`แจ้งเตือนทางอีเมล ${w.bathroom.name}`}
                  disabled={saving.has(w.bathroom.id)}
                  onClick={() => toggle(w)}
                />
              </li>
            ))}
          </ul>
        </Card>

        <SoundSettings />
      </div>
    </div>
  )
}
