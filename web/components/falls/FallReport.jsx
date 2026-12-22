// The printable fall report (A4). Always black on white, whatever the theme, so the
// screen, the paper and the PDF look the same. Colours are plain Tailwind on purpose.
import Link from 'next/link'
import { ArrowLeft, Download } from 'lucide-react'
import PrintButton from '@/components/falls/PrintButton'
import { formatConfidence, isTestFall, TEST_FALL_LABEL } from '@/lib/fall-display'
import { cellLabel, SLOTS, WEEKDAYS } from '@/lib/fall-matrix'
import { summariseFalls, verdictText } from '@/lib/fall-report'
import { formatDate, formatDateTime } from '@/lib/format'

// Past this the paper is no use; the CSV file has every row
const MAX_ROWS = 300

const BUTTON =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-100'
const TH = 'border-b border-neutral-400 px-2 py-1.5 text-left font-semibold'
const TD = 'border-b border-neutral-200 px-2 py-1.5 align-top'
const H2 = 'mb-2 mt-8 text-base font-bold [break-after:avoid]'

/** @param {{ from?: string, to?: string }} filters */
function periodText({ from, to }) {
  const day = (/** @type {string} */ d) => formatDate(`${d}T00:00:00+07:00`)
  if (from && to) return from === to ? day(from) : `${day(from)} – ${day(to)}`
  if (from) return `ตั้งแต่ ${day(from)} ถึงปัจจุบัน`
  if (to) return `ตั้งแต่เริ่มเก็บข้อมูล ถึง ${day(to)}`
  return 'ข้อมูลทั้งหมดที่มีในระบบ'
}

/**
 * @param {{
 *   falls: import('@/lib/fall-events').FallEventItem[],
 *   filters: ReturnType<typeof import('@/lib/fall-stats').parseFallFilters>,
 *   houseName?: string,
 *   bathroomName?: string,
 *   query: string,
 *   createdBy: string,
 * }} props
 */
export default function FallReport({ falls, filters, houseName, bathroomName, query, createdBy }) {
  const { totals, matrix, bathrooms, testCount } = summariseFalls(falls)
  const reviewed = totals.real + totals.falseAlarm
  const withReal = new URLSearchParams(query)
  withReal.set('real', '1')
  const withTests = new URLSearchParams(query)
  withTests.delete('real')
  const scope = [
    ['ช่วงเวลา', periodText(filters)],
    [
      'ขอบเขต',
      [houseName ?? 'ทุกบ้าน', bathroomName ?? (houseName ? 'ทุกห้องน้ำ' : null)]
        .filter(Boolean)
        .join(' · '),
    ],
    ...(filters.weekday !== undefined && filters.slot !== undefined
      ? [['เฉพาะ', cellLabel({ weekday: filters.weekday, slot: filters.slot })]]
      : []),
    ...(filters.counted ? [['หมายเหตุ', 'ไม่รวมเหตุการณ์ที่ยืนยันว่าแจ้งเตือนผิด']] : []),
    ['จัดทำโดย', `${createdBy} · ${formatDateTime(new Date())}`],
  ]

  return (
    <div className="min-h-screen bg-white text-neutral-900 [color-scheme:light]">
      <style>{'@page { size: A4; margin: 14mm } @media print { body { background: #fff } }'}</style>
      <div className="mx-auto max-w-[210mm] px-4 py-5 sm:px-8 print:max-w-none print:p-0">
        <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-5 print:hidden">
          <Link href={`/admin/falls?${query}`} className={BUTTON}>
            <ArrowLeft className="size-4" /> กลับ
          </Link>
          <a href={`/api/fall-events/export?${query}`} className={`${BUTTON} ml-auto`}>
            <Download className="size-4" /> CSV
          </a>
          <PrintButton />
        </div>

        <header>
          <p className="text-sm font-semibold text-neutral-500">FallSense</p>
          <h1 className="text-2xl font-bold">รายงานเหตุการณ์การล้มในห้องน้ำ</h1>
          <dl className="mt-3 grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 text-sm">
            {scope.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-neutral-500">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </header>

        {testCount > 0 && (
          <div className="mt-4 rounded-lg border border-amber-500 bg-amber-50 px-4 py-3 text-sm">
            <b>รายงานนี้มีข้อมูลทดสอบ {testCount} รายการ</b> จากทั้งหมด {totals.total} รายการ
            ห้ามนำตัวเลขไปใช้เป็นผลการทดลอง{' '}
            <Link href={`/admin/falls/report?${withReal}`} className="underline print:hidden">
              ตัดข้อมูลทดสอบออก
            </Link>
          </div>
        )}
        {filters.real && (
          <p className="mt-4 text-sm text-neutral-600">
            ไม่รวมข้อมูลทดสอบและการล้มจำลอง{' '}
            <Link href={`/admin/falls/report?${withTests}`} className="underline print:hidden">
              แสดงข้อมูลทดสอบด้วย
            </Link>
          </p>
        )}

        <h2 className={H2}>สรุป</h2>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
          {[
            ['ตรวจพบทั้งหมด', totals.total],
            ['ยืนยันว่าล้มจริง', totals.real],
            ['แจ้งเตือนผิด', totals.falseAlarm],
            ['รอยืนยัน', totals.pending],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-neutral-300 px-3 py-2">
              <dt className="text-xs text-neutral-600">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-neutral-700">
          {reviewed > 0
            ? `แจ้งเตือนผิดคิดเป็น ${((totals.falseAlarm / reviewed) * 100).toFixed(1)}% ของ ${reviewed} เหตุการณ์ที่ครอบครัวยืนยันผลแล้ว ค่านี้ไม่ใช่ความแม่นยำของโมเดล เพราะไม่ได้นับการล้มที่ระบบตรวจไม่พบ`
            : 'ยังไม่มีเหตุการณ์ที่ครอบครัวยืนยันผล จึงยังคำนวณสัดส่วนแจ้งเตือนผิดไม่ได้'}
        </p>

        {falls.length > 0 && (
          <>
            <h2 className={H2}>แยกตามห้องน้ำ</h2>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className={TH}>บ้าน</th>
                    <th className={TH}>ห้องน้ำ</th>
                    <th className={`${TH} !text-right`}>ตรวจพบ</th>
                    <th className={`${TH} !text-right`}>ล้มจริง</th>
                    <th className={`${TH} !text-right`}>แจ้งเตือนผิด</th>
                    <th className={`${TH} !text-right`}>รอยืนยัน</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {bathrooms.map((b) => (
                    <tr key={b.id} className="[break-inside:avoid]">
                      <td className={TD}>{b.house}</td>
                      <td className={TD}>{b.bathroom}</td>
                      <td className={`${TD} text-right`}>{b.total}</td>
                      <td className={`${TD} text-right`}>{b.real}</td>
                      <td className={`${TD} text-right`}>{b.falseAlarm}</td>
                      <td className={`${TD} text-right`}>{b.pending}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <section className="[break-inside:avoid]">
              <h2 className={H2}>จำนวนการล้มตามวันและช่วงเวลา (ไม่รวมแจ้งเตือนผิด)</h2>
              <table className="w-full text-center text-sm tabular-nums">
                <thead>
                  <tr>
                    <th className={TH}>วัน</th>
                    {SLOTS.map((s) => (
                      <th key={s.name} className={`${TH} !text-center`}>
                        {s.name}
                        <span className="block text-xs font-normal text-neutral-600">
                          {s.hours}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.map((row, i) => (
                    <tr key={WEEKDAYS[i].long}>
                      <th className={`${TD} text-left font-normal`}>{WEEKDAYS[i].long}</th>
                      {row.map((n, slot) => (
                        <td key={slot} className={`${TD} ${n ? 'font-bold' : 'text-neutral-400'}`}>
                          {n || '–'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        <h2 className={H2}>รายการเหตุการณ์</h2>
        {falls.length === 0 ? (
          <p className="text-sm text-neutral-600">ไม่พบเหตุการณ์ที่ตรงกับเงื่อนไข</p>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[620px] text-xs print:min-w-0">
              <thead>
                <tr>
                  <th className={TH}>วันเวลา</th>
                  <th className={TH}>บ้าน · ห้องน้ำ</th>
                  <th className={`${TH} !text-right`}>ความเชื่อมั่น</th>
                  <th className={TH}>ผลตรวจสอบ</th>
                  <th className={TH}>หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {falls.slice(0, MAX_ROWS).map((e) => (
                  <tr key={e.id} className="[break-inside:avoid]">
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTime(e.detectedAt)}</td>
                    <td className={TD}>
                      {e.bathroom.house.name} · {e.bathroom.name}
                      {isTestFall(e) && (
                        <span className="text-neutral-500"> ({TEST_FALL_LABEL})</span>
                      )}
                    </td>
                    <td className={`${TD} text-right tabular-nums`}>
                      {formatConfidence(e.confidence)}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{verdictText(e)}</td>
                    <td className={`${TD} break-words`}>{e.review?.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {falls.length > MAX_ROWS && (
          <p className="mt-2 text-sm text-neutral-600">
            แสดง {MAX_ROWS} รายการล่าสุดจาก {falls.length} รายการ ดูครบทุกรายการได้ในไฟล์ CSV
          </p>
        )}
      </div>
    </div>
  )
}
