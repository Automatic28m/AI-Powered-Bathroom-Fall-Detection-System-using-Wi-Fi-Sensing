// Names of the day × time matrix cells (WA-16, WU-2): Bangkok weekdays, Monday first,
// and four 6-hour slots, named the way people talk about the day. Plain data, so pages can label a cell without loading the charts.

export const WEEKDAYS = [
  { short: 'จ.', long: 'วันจันทร์' },
  { short: 'อ.', long: 'วันอังคาร' },
  { short: 'พ.', long: 'วันพุธ' },
  { short: 'พฤ.', long: 'วันพฤหัสบดี' },
  { short: 'ศ.', long: 'วันศุกร์' },
  { short: 'ส.', long: 'วันเสาร์' },
  { short: 'อา.', long: 'วันอาทิตย์' },
]
export const SLOTS = [
  { name: 'กลางคืน', hours: '00–06 น.' },
  { name: 'เช้า', hours: '06–12 น.' },
  { name: 'บ่าย', hours: '12–18 น.' },
  { name: 'เย็น–ค่ำ', hours: '18–24 น.' },
]
/**
 * A matrix cell: weekday 1 (Monday) … 7 (Sunday), slot 0 (00–06) … 3 (18–24),
 * the same numbers as the ?weekday= &slot= filter of /api/fall-events.
 * @typedef {{ weekday: number, slot: number }} MatrixCell
 */

/** @param {MatrixCell} cell */
export const cellLabel = ({ weekday, slot }) =>
  `${WEEKDAYS[weekday - 1].long} ช่วง${SLOTS[slot].name} (${SLOTS[slot].hours})`
