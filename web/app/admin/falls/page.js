// /admin/falls — WA-16 full fall history (Wireframes.md §2, §9)
// The dashboard matrix links here with ?weekday=&slot=&from=&houseId=&bathroomId=
// to list the falls of one cell. The API checks every filter again.
import FallHistory from '@/components/falls/FallHistory'
import { requirePageRole } from '@/lib/session'

export const metadata = { title: 'ประวัติการล้ม — FallSense' }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const ID = /^[1-9]\d*$/

/** @param {string | string[] | undefined} v */
const one = (v) => (Array.isArray(v) ? v[0] : v) ?? ''

/** @param {{ searchParams: Promise<Record<string, string | string[] | undefined>> }} props */
export default async function FallHistoryPage({ searchParams }) {
  await requirePageRole('admin')
  const q = await searchParams
  const houseId = one(q.houseId)
  const bathroomId = one(q.bathroomId)
  const from = one(q.from)
  const to = one(q.to)
  const weekday = Number(one(q.weekday))
  const slot = Number(one(q.slot))
  const validCell =
    one(q.weekday) !== '' &&
    one(q.slot) !== '' &&
    Number.isInteger(weekday) &&
    weekday >= 1 &&
    weekday <= 7 &&
    Number.isInteger(slot) &&
    slot >= 0 &&
    slot <= 3

  return (
    <FallHistory
      initial={{
        houseId: ID.test(houseId) ? houseId : '',
        // A bathroom filter only makes sense inside its house
        bathroomId: ID.test(houseId) && ID.test(bathroomId) ? bathroomId : '',
        from: DAY.test(from) ? from : '',
        to: DAY.test(to) ? to : '',
        cell: validCell ? { weekday, slot } : null,
      }}
    />
  )
}
