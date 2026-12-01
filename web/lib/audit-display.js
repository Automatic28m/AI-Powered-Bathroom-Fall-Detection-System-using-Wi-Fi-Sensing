// Thai labels and one-line summaries for audit_logs rows (WA-17).
// Safe to import in the browser: no server-only code.

export const ACTION_LABELS = {
  create: { label: 'เพิ่ม', className: 'bg-[#00b074]/15 text-[#009663]' },
  update: { label: 'แก้ไข', className: 'bg-[#2d9cdb]/15 text-[#2d9cdb]' },
  delete: { label: 'ลบ', className: 'bg-[#ff5b5b]/15 text-[#e64545]' },
}

export const ENTITY_LABELS = {
  account: 'บัญชี',
  house: 'บ้าน',
  bathroom: 'ห้องน้ำ',
  baseline: 'Baseline',
  bathroom_watcher: 'การจับคู่ผู้ติดตาม',
}

// Names of the details fields shown in the "changes" list
const FIELD_LABELS = {
  name: 'ชื่อ',
  address: 'ที่อยู่',
  rxMac: 'Rx MAC',
  isActive: 'สถานะบัญชี',
  houseId: 'รหัสบ้าน',
  houseName: 'บ้าน',
  role: 'บทบาท',
  email: 'อีเมล',
  username: 'ชื่อผู้ใช้',
  bathroomName: 'ห้องน้ำ',
  recordedAt: 'วันเวลาที่บันทึก',
  filePath: 'ไฟล์',
  sizeBytes: 'ขนาดไฟล์ (ไบต์)',
  alertsEnabled: 'การแจ้งเตือนทางอีเมล',
}

const HIDDEN_FIELDS = new Set(['actorUsername', 'bathroomId', 'houseId'])

/**
 * @param {unknown} v
 * @returns {v is { from: unknown, to: unknown }}
 */
const isChange = (v) => typeof v === 'object' && v !== null && 'from' in v && 'to' in v

/** The value after the change, for fields stored as { from, to } @param {unknown} v */
const current = (v) => (isChange(v) ? v.to : v)

/** @param {unknown} v */
export function formatValue(v) {
  if (v === null || v === undefined || v === '') return '—'
  if (v === true) return 'เปิด'
  if (v === false) return 'ปิด'
  if (v === 'admin') return 'ผู้ดูแลระบบ'
  if (v === 'user') return 'ผู้ใช้งาน'
  return String(v)
}

/**
 * Short text for the "รายละเอียด" column: what the action was done to.
 * @param {string} entityType
 * @param {Record<string, unknown>} details
 */
export function summaryOf(entityType, details) {
  const d = details ?? {}
  switch (entityType) {
    case 'account':
      return formatValue(current(d.username))
    case 'house':
      return formatValue(current(d.name))
    case 'bathroom':
      return [current(d.name), current(d.houseName)].filter(Boolean).join(' · ') || '—'
    case 'baseline':
      return `${formatValue(current(d.bathroomName))}`
    case 'bathroom_watcher':
      return `${formatValue(d.username)} → ${formatValue(d.bathroomName)}`
    default:
      return '—'
  }
}

/**
 * Every field of the details, for the expanded row. Updates show "from → to".
 * @param {Record<string, unknown>} details
 * @returns {{ key: string, label: string, text: string, changed: boolean }[]}
 */
export function detailLines(details) {
  return Object.entries(details ?? {})
    .filter(([key]) => !HIDDEN_FIELDS.has(key) || isChange(details[key]))
    .map(([key, value]) => ({
      key,
      label: FIELD_LABELS[/** @type {keyof typeof FIELD_LABELS} */ (key)] ?? key,
      text: isChange(value)
        ? `${formatValue(value.from)} → ${formatValue(value.to)}`
        : formatValue(value),
      changed: isChange(value),
    }))
}
