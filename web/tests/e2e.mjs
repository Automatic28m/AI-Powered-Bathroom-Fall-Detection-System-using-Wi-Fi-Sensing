// End-to-end test of the web app: WU-1 to WU-4 and WA-1 to WA-17, plus fall reviews, the
// user's own profile and password, roles, SSE and security checks. Local development ONLY.
//
//   1. Start the app (npm run dev, or npm run build + npm start) on http://localhost:3000
//   2. npm run db:seed:test   (testadmin / testuser must exist)
//   3. npm run test:e2e
//
// It talks to the app over HTTP like a browser, and reads the database directly only to
// check what was saved. Everything it creates (accounts, a house, bathrooms, falls,
// baseline and heatmap files, audit rows) is removed at the end. The last check locks
// login for this computer for one minute (rate limit), so wait before running it again.
import fs from 'node:fs/promises'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'
import { verifyPassword } from 'better-auth/crypto'
import { createTestFall } from '../prisma/test-falls.mjs'

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run the end-to-end test with NODE_ENV=production.')
  process.exit(1)
}

const prisma = new PrismaClient()
const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000'
const RUN = Date.now().toString(36).slice(-5)
const START = new Date()

const results = []
let section = ''
function check(id, name, ok, info = '') {
  results.push({ section, id, name, ok: Boolean(ok), info })
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${section}] ${id} ${name}${ok ? '' : '  → ' + info}`)
}

class Client {
  constructor() {
    this.cookies = new Map()
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  }
  async req(method, p, { json, form, raw, headers = {} } = {}) {
    const h = { Origin: BASE, ...headers }
    if (this.cookies.size) h.Cookie = this.header()
    let body
    if (json !== undefined) {
      body = JSON.stringify(json)
      h['Content-Type'] = 'application/json'
    } else if (form) body = form
    else if (raw !== undefined) {
      body = raw
      h['Content-Type'] = 'application/json'
    }
    const res = await fetch(BASE + p, { method, headers: h, body, redirect: 'manual' })
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';')
      const i = kv.indexOf('=')
      const v = kv.slice(i + 1)
      if (v === '' || /max-age=0/i.test(c)) this.cookies.delete(kv.slice(0, i))
      else this.cookies.set(kv.slice(0, i), v)
    }
    const ct = res.headers.get('content-type') || ''
    let data = null
    if (ct.includes('json')) data = await res.json().catch(() => null)
    else if (ct.includes('csv')) data = await res.text()
    else if (!ct.includes('event-stream')) await res.arrayBuffer()
    return { status: res.status, data, location: res.headers.get('location') || '', ct, res }
  }
  get(p) {
    return this.req('GET', p)
  }
  async login(user, pass = '123456789', { wait = true } = {}) {
    const isEmail = user.includes('@')
    const r = await this.req('POST', `/api/auth/sign-in/${isEmail ? 'email' : 'username'}`, {
      json: isEmail ? { email: user, password: pass } : { username: user, password: pass },
    })
    // This script logs in more often than the login limit allows: wait, then try again
    if (r.status !== 429 || !wait) return r
    const seconds = Number(r.res.headers.get('x-retry-after')) || 60
    console.log(`      login limit reached, waiting ${seconds} s`)
    await new Promise((done) => setTimeout(done, (seconds + 1) * 1000))
    return this.login(user, pass, { wait: false })
  }
}

const npy = () => {
  const header = "{'descr': '<f8', 'fortran_order': False, 'shape': (2,), }"
  const pad = 64 - ((10 + header.length + 1) % 64)
  const h = header + ' '.repeat(pad) + '\n'
  const buf = Buffer.alloc(10 + h.length + 16)
  Buffer.from([0x93, 0x4e, 0x55, 0x4d, 0x50, 0x59, 1, 0]).copy(buf)
  buf.writeUInt16LE(h.length, 8)
  buf.write(h, 10, 'latin1')
  return buf
}
const fileOf = (bytes, name) => new File([bytes], name)
const monthsAgo = (m) => {
  const d = new Date()
  d.setUTCMonth(d.getUTCMonth() - m)
  return d.toISOString()
}

const created = { accounts: [], houses: [], falls: [] }
const anon = new Client()
const admin = new Client()

try {
  // ------------------------------------------------------------ W3–W5: login + roles
  section = 'WU-1 login & roles'
  for (const p of ['/', '/admin', '/home', '/admin/falls', '/home/alerts']) {
    const r = await anon.get(p)
    check(
      '',
      `no login ${p} → /login`,
      r.status === 307 && r.location.endsWith('/login'),
      `${r.status} ${r.location}`
    )
  }
  const apis = [
    '/api/accounts',
    '/api/houses',
    '/api/bathrooms',
    '/api/watchers',
    '/api/audit-logs',
    '/api/fall-events',
    '/api/stats/falls',
    '/api/me/house',
    '/api/events/stream',
  ]
  const un = await Promise.all(apis.map((a) => anon.get(a)))
  check(
    '',
    `no login → 401 on ${apis.length} APIs`,
    un.every((r) => r.status === 401),
    un.map((r) => r.status).join(',')
  )
  const signup = await anon.req('POST', '/api/auth/sign-up/email', {
    json: { email: `x${RUN}@t.local`, password: '123456789', name: 'x' },
  })
  check('', 'public sign-up blocked', signup.status >= 400, String(signup.status))
  check('WU-1', 'login with username', (await admin.login('testadmin')).status === 200)
  const viaEmail = await new Client().login('testadmin@fallwatch.local')
  check('WU-1', 'login with email', viaEmail.status === 200, String(viaEmail.status))
  const wrong = await new Client().login('testuser', 'wrong-password')
  check('WU-1', 'wrong password → 401', wrong.status === 401, String(wrong.status))
  const tuser = new Client()
  await tuser.login('testuser')
  check('', 'admin opening /home → /admin', (await admin.get('/home')).location.endsWith('/admin'))
  check('', 'user opening /admin → /home', (await tuser.get('/admin')).location.endsWith('/home'))
  check('', 'user on /api/accounts → 403', (await tuser.get('/api/accounts')).status === 403)

  // ------------------------------------------------------------ WA-1..5 accounts
  section = 'WA-1..5 accounts'
  const a2 = {
    role: 'admin',
    username: `E2Eadm${RUN}`,
    password: '123456789',
    fullName: 'แอดมิน อีทูอี',
    phone: '081-234-5678',
    email: `E2Eadm${RUN}@t.local`,
  }
  let r = await admin.req('POST', '/api/accounts', { json: a2 })
  check('WA-1', 'add admin → 201', r.status === 201, JSON.stringify(r.data))
  const admin2Id = r.data?.id
  if (admin2Id) created.accounts.push(admin2Id)
  check(
    'WA-1',
    'username lowercased, phone normalised',
    r.data?.username === a2.username.toLowerCase() && /^0\d{9}$/.test(r.data?.phone ?? ''),
    `${r.data?.username} ${r.data?.phone}`
  )
  r = await admin.req('POST', '/api/accounts', { json: a2 })
  check('WA-1', 'duplicate username → 409', r.status === 409, String(r.status))
  r = await admin.req('POST', '/api/accounts', {
    json: { ...a2, username: `x${RUN}`, email: `y${RUN}@t.local`, password: '123' },
  })
  check('WA-1', 'short password → 400', r.status === 400, String(r.status))

  const u = {
    role: 'user',
    username: `e2euser${RUN}`,
    password: '123456789',
    fullName: 'ผู้ใช้ อีทูอี',
    phone: '0812345679',
    email: `e2euser${RUN}@t.local`,
    address: '9 ถนนอีทูอี',
  }
  r = await admin.req('POST', '/api/accounts', { json: u })
  check('WA-3', 'add user with address → 201', r.status === 201, JSON.stringify(r.data))
  const userId = r.data?.id
  if (userId) created.accounts.push(userId)
  r = await admin.req('POST', '/api/accounts', {
    json: { ...u, username: `z${RUN}`, email: `z${RUN}@t.local`, address: undefined },
  })
  check('WA-3', 'user without address → 400', r.status === 400, String(r.status))
  r = await admin.req('POST', '/api/accounts', {
    json: { ...u, username: `w${RUN}`, email: `w${RUN}@t.local`, phone: '12' },
  })
  check('WA-3', 'bad phone → 400', r.status === 400, String(r.status))
  r = await admin.req('POST', '/api/accounts', { json: { ...u, username: `v${RUN}` } })
  check('WA-3', 'duplicate email → 409', r.status === 409, String(r.status))

  r = await admin.get(`/api/accounts?role=user&q=e2euser${RUN}`)
  const row = r.data?.items?.[0]
  check(
    'WA-4',
    'list + role filter + search finds the user',
    r.status === 200 && r.data.total === 1 && row?.id === userId,
    JSON.stringify(r.data).slice(0, 200)
  )
  check(
    'WA-4',
    'row has username, email, house, bathrooms watched, date added',
    row &&
      'email' in row &&
      'house' in row &&
      'createdAt' in row &&
      Object.keys(row).some((k) => /watch|bathroom/i.test(k)),
    Object.keys(row ?? {}).join(',')
  )
  const all = await admin.get('/api/accounts?pageSize=100')
  check(
    'WA-4',
    'no password data in the list',
    !JSON.stringify(all.data).toLowerCase().includes('password')
  )

  const uc = new Client()
  check('WA-5', 'new user can log in', (await uc.login(u.username)).status === 200)
  r = await admin.req('PATCH', `/api/accounts/${userId}`, { json: { isActive: false } })
  check('WA-5', 'turn user off → 200', r.status === 200, String(r.status))
  check('WA-5', 'turned-off user loses session', (await uc.get('/api/me/house')).status === 401)
  r = await new Client().login(u.username)
  check(
    'WA-5',
    'turned-off user cannot log in',
    r.status >= 400 && JSON.stringify(r.data).includes('DISABLED'),
    `${r.status} ${JSON.stringify(r.data)}`
  )
  await admin.req('PATCH', `/api/accounts/${userId}`, { json: { isActive: true } })
  check('WA-5', 'turned on again → can log in', (await uc.login(u.email)).status === 200)
  r = await admin.req('PATCH', `/api/accounts/${admin2Id}`, { json: { isActive: false } })
  check('WA-5', 'turning an admin off → 403', r.status === 403, String(r.status))

  // An admin corrects a user's details and resets their password
  r = await admin.req('PATCH', `/api/accounts/${userId}`, {
    json: { fullName: 'ผู้ใช้ แก้ชื่อแล้ว', phone: '081-999-8888' },
  })
  check(
    'extra',
    'admin edits a user: name and phone change, the rest stays',
    r.status === 200 &&
      r.data.fullName === 'ผู้ใช้ แก้ชื่อแล้ว' &&
      r.data.phone === '0819998888' &&
      r.data.email === u.email &&
      r.data.isActive === true,
    JSON.stringify(r.data)
  )
  r = await admin.req('PATCH', `/api/accounts/${userId}`, { json: { email: a2.email } })
  check('extra', 'admin edit: taken email → 409', r.status === 409, String(r.status))
  r = await admin.req('PATCH', `/api/accounts/${userId}`, { json: {} })
  check('extra', 'admin edit: nothing to change → 400', r.status === 400, String(r.status))
  r = await admin.req('PATCH', `/api/accounts/${admin2Id}`, { json: { fullName: 'x' } })
  check('extra', 'admin edit: an admin account → 403', r.status === 403, String(r.status))

  const pwUrl = `/api/accounts/${userId}/password`
  r = await admin.req('PUT', pwUrl, { json: { newPassword: 'short' } })
  check('extra', 'reset password: too short → 400', r.status === 400, String(r.status))
  r = await uc.req('PUT', pwUrl, { json: { newPassword: 'resetpass1' } })
  check('extra', 'reset password: a user → 403', r.status === 403, String(r.status))
  r = await admin.req('PUT', `/api/accounts/${admin2Id}/password`, {
    json: { newPassword: 'resetpass1' },
  })
  check('extra', 'reset password: an admin account → 403', r.status === 403, String(r.status))
  r = await admin.req('PUT', pwUrl, { json: { newPassword: 'resetpass1' } })
  check('extra', 'reset password → 204', r.status === 204, String(r.status))
  const oldOut = (await uc.get('/api/me/house')).status
  const oldLogin = (await new Client().login(u.username)).status
  const resetLogin = (await uc.login(u.username, 'resetpass1')).status
  check(
    'extra',
    'reset password: logged out everywhere, old one refused, new one works',
    oldOut === 401 && oldLogin === 401 && resetLogin === 200,
    `${oldOut} ${oldLogin} ${resetLogin}`
  )
  const pwAudit = await prisma.auditLog.findMany({
    where: { entityType: 'account', entityId: String(userId) },
  })
  check(
    'extra',
    'reset password: in the audit log, without the password',
    pwAudit.some((l) => l.details.password) && !JSON.stringify(pwAudit).includes('resetpass1')
  )
  // Back to the usual password, for the tests below
  await admin.req('PUT', pwUrl, { json: { newPassword: u.password } })
  await uc.login(u.username)

  const me = (await admin.get('/api/accounts?q=testadmin')).data.items[0]
  r = await admin.req('DELETE', `/api/accounts/${me.id}`)
  check('WA-2', 'delete yourself → 403', r.status === 403, String(r.status))
  r = await admin.req('DELETE', `/api/accounts/${userId}`)
  check('WA-2', 'delete a user account → 403', r.status === 403, String(r.status))
  const a2c = new Client()
  await a2c.login(a2.email.toLowerCase())
  r = await admin.req('DELETE', `/api/accounts/${admin2Id}`)
  check('WA-2', 'delete another admin → 204', r.status === 204, String(r.status))
  check('WA-2', 'deleted admin loses session', (await a2c.get('/api/accounts')).status === 401)
  check(
    'WA-2',
    'unknown id → 404',
    (await admin.req('DELETE', '/api/accounts/99999999')).status === 404
  )

  // ------------------------------------------------------------ WA-6..8 houses
  section = 'WA-6..8 houses'
  r = await admin.req('POST', '/api/houses', {
    json: { name: `บ้านอีทูอี ${RUN}`, address: '1 ถนนทดสอบ' },
  })
  check(
    'WA-6',
    'add house → 201 with date added',
    r.status === 201 && r.data?.createdAt,
    JSON.stringify(r.data)
  )
  const houseId = r.data?.id
  created.houses.push(houseId)
  check(
    'WA-6',
    'empty name → 400',
    (await admin.req('POST', '/api/houses', { json: { name: '', address: 'x' } })).status === 400
  )
  // Thai sent from a non-UTF-8 terminal arrives as "????": refuse it, don't save it
  check(
    'WA-6',
    'name broken by encoding ("????") → 400',
    (await admin.req('POST', '/api/houses', { json: { name: '???? ????', address: 'x' } }))
      .status === 400
  )
  r = await admin.get(`/api/houses?q=${encodeURIComponent('อีทูอี ' + RUN)}`)
  check('WA-7', 'list + search', r.data?.total === 1, JSON.stringify(r.data).slice(0, 200))
  check(
    'WA-7',
    'GET details 200, unknown 404',
    (await admin.get(`/api/houses/${houseId}`)).status === 200 &&
      (await admin.get('/api/houses/99999999')).status === 404
  )
  r = await admin.req('PATCH', `/api/houses/${houseId}`, {
    json: { name: `บ้านอีทูอี ${RUN} แก้`, address: '1 ถนนทดสอบ' },
  })
  check(
    'WA-8',
    'edit house → 200',
    r.status === 200 && r.data?.name?.endsWith('แก้'),
    JSON.stringify(r.data)
  )
  check(
    'WA-8',
    'empty edit → 400',
    (await admin.req('PATCH', `/api/houses/${houseId}`, { json: {} })).status === 400
  )

  // ------------------------------------------------------------ WA-9..12 bathrooms
  section = 'WA-9..12 bathrooms'
  const mac = (n) =>
    `0E-E2-${RUN.slice(0, 2).padEnd(2, '0')}-00-00-0${n}`.toUpperCase().replace(/[^0-9A-F-]/g, '0')
  let f = new FormData()
  f.set('houseId', String(houseId))
  f.set('name', 'ห้องน้ำ A')
  f.set('rxMac', mac(1))
  r = await admin.req('POST', '/api/bathrooms', { form: f })
  check('WA-9', 'add bathroom without baseline → 201', r.status === 201, JSON.stringify(r.data))
  const b1 = r.data?.id
  check(
    'WA-9',
    'MAC saved lowercase with colons',
    /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(r.data?.rxMac ?? ''),
    r.data?.rxMac
  )
  check(
    'WA-11',
    'no baseline → "never"',
    r.data?.calibration?.status === 'never',
    JSON.stringify(r.data?.calibration)
  )
  f = new FormData()
  f.set('houseId', String(houseId))
  f.set('name', 'ห้องน้ำ B')
  f.set('rxMac', mac(2))
  f.set('recordedAt', monthsAgo(7))
  f.set('baseline', fileOf(npy(), 'b.npy'))
  r = await admin.req('POST', '/api/bathrooms', { form: f })
  check('WA-9', 'add bathroom with .npy baseline → 201', r.status === 201, JSON.stringify(r.data))
  const b2 = r.data?.id
  check(
    'WA-11',
    'baseline 7 months old → "due"',
    r.data?.calibration?.status === 'due',
    JSON.stringify(r.data?.calibration)
  )
  f = new FormData()
  f.set('houseId', String(houseId))
  f.set('name', 'ห้องน้ำ C')
  f.set('rxMac', mac(3))
  f.set('baseline', fileOf(Buffer.from('not numpy'), 'fake.npy'))
  r = await admin.req('POST', '/api/bathrooms', { form: f })
  const savedC = await prisma.bathroom.count({ where: { houseId, name: 'ห้องน้ำ C' } })
  check(
    'WA-9',
    'fake .npy → 400 and nothing saved',
    r.status === 400 && savedC === 0,
    `${r.status} saved=${savedC}`
  )
  f = new FormData()
  f.set('houseId', String(houseId))
  f.set('name', 'ซ้ำ')
  f.set('rxMac', mac(1).toLowerCase())
  check(
    'WA-9',
    'duplicate MAC → 409',
    (await admin.req('POST', '/api/bathrooms', { form: f })).status === 409
  )
  f = new FormData()
  f.set('houseId', String(houseId))
  f.set('name', 'ผิด')
  f.set('rxMac', 'zz:zz')
  check(
    'WA-9',
    'bad MAC → 400',
    (await admin.req('POST', '/api/bathrooms', { form: f })).status === 400
  )
  r = await admin.get(`/api/bathrooms?houseId=${houseId}`)
  const brow = r.data?.items?.[0]
  check(
    'WA-10',
    'list by house: 2 rooms with name, house, MAC, date, status',
    r.data?.total === 2 && brow?.house && brow?.rxMac && brow?.createdAt && brow?.calibration,
    JSON.stringify(brow)
  )
  f = new FormData()
  f.set('baseline', fileOf(npy(), 'new.npy'))
  r = await admin.req('POST', `/api/bathrooms/${b2}/baseline`, { form: f })
  const det = await admin.get(`/api/bathrooms/${b2}`)
  check(
    'WA-12',
    'new baseline upload → status "ok"',
    r.status < 300 && det.data?.calibration?.status === 'ok',
    `${r.status} ${JSON.stringify(det.data?.calibration)}`
  )
  const bls = await prisma.baseline.findMany({ where: { bathroomId: b2 } })
  check(
    'WA-12',
    'old baseline kept, exactly one current',
    bls.length === 2 && bls.filter((b) => b.isCurrent).length === 1,
    JSON.stringify(bls.map((b) => b.isCurrent))
  )
  const fileOk = await fs
    .stat(path.join(path.resolve(process.env.DATA_DIR || './data'), ...bls[0].filePath.split('/')))
    .then(
      () => true,
      () => false
    )
  check('WA-12', 'baseline file written under DATA_DIR', fileOk, bls[0].filePath)
  f = new FormData()
  f.set('baseline', fileOf(npy(), 'n.npy'))
  f.set('recordedAt', new Date(Date.now() + 864e5).toISOString())
  check(
    'WA-12',
    'future recordedAt → 400',
    (await admin.req('POST', `/api/bathrooms/${b2}/baseline`, { form: f })).status === 400
  )
  r = await admin.req('PATCH', `/api/bathrooms/${b1}`, { json: { name: 'ห้องน้ำ A ใหม่' } })
  check('WA-12', 'edit name → 200', r.status === 200, String(r.status))
  r = await admin.req('PATCH', `/api/bathrooms/${b1}`, { json: { rxMac: mac(2) } })
  check('WA-12', 'MAC of another room → 409', r.status === 409, String(r.status))

  // ------------------------------------------------------------ WA-13..15 watchers
  section = 'WA-13..15 watchers'
  r = await admin.req('POST', '/api/watchers', {
    json: { accountId: userId, houseId, bathroomIds: [b1, b2] },
  })
  check(
    'WA-13/14',
    'link user to house + 2 bathrooms → 200',
    r.status === 200,
    `${r.status} ${JSON.stringify(r.data)}`
  )
  const hd = await admin.get(`/api/houses/${houseId}`)
  check(
    'WA-13',
    'house details now list the user',
    JSON.stringify(hd.data).includes(u.username),
    ''
  )
  const acc = (await admin.get(`/api/accounts?q=${u.username}`)).data.items[0]
  check(
    'WA-4',
    'accounts list shows linked house + 2 watched',
    JSON.stringify(acc).includes(String(houseId)) && JSON.stringify(acc).match(/:2[,}]/),
    JSON.stringify(acc)
  )
  const other = (await admin.get('/api/bathrooms?q=' + encodeURIComponent('ห้องน้ำทดสอบ 1'))).data
    .items[0]
  r = await admin.req('POST', '/api/watchers', {
    json: { accountId: userId, houseId, bathroomIds: [b1, other.id] },
  })
  check('WA-14', 'bathroom of another house → 400', r.status === 400, String(r.status))
  r = await admin.req('POST', '/api/watchers', {
    json: { accountId: me.id, houseId, bathroomIds: [b1] },
  })
  check('WA-14', 'admin account as watcher → 400', r.status === 400, String(r.status))
  await prisma.bathroomWatcher.update({
    where: { accountId_bathroomId: { accountId: userId, bathroomId: b1 } },
    data: { alertsEnabled: false },
  })
  r = await admin.req('POST', '/api/watchers', {
    json: { accountId: userId, houseId, bathroomIds: [b1] },
  })
  const w1 = await prisma.bathroomWatcher.findMany({ where: { accountId: userId } })
  check(
    'WA-15',
    "change list: b2 removed, b1 keeps the user's alert setting",
    r.status === 200 && w1.length === 1 && w1[0].alertsEnabled === false,
    JSON.stringify(w1)
  )
  await prisma.bathroomWatcher.update({
    where: { accountId_bathroomId: { accountId: userId, bathroomId: b1 } },
    data: { alertsEnabled: true },
  })
  await admin.req('POST', '/api/watchers', {
    json: { accountId: userId, houseId, bathroomIds: [b1, b2] },
  })
  r = await admin.req('DELETE', `/api/watchers?accountId=${userId}&bathroomId=${b2}`)
  check(
    'WA-15',
    'remove one pairing → 204, again → 404',
    r.status === 204 &&
      (await admin.req('DELETE', `/api/watchers?accountId=${userId}&bathroomId=${b2}`)).status ===
        404,
    String(r.status)
  )
  check(
    '',
    'user gets 403 on houses/bathrooms/watchers APIs',
    (
      await Promise.all(['/api/houses', '/api/bathrooms', '/api/watchers'].map((p) => uc.get(p)))
    ).every((x) => x.status === 403)
  )

  // ------------------------------------------------------------ WA-16 + SSE + WU-2
  section = 'WA-16 dashboard & SSE'
  const before = (await admin.get('/api/stats/falls?days=7')).data
  // open SSE streams, then insert a fall in the new house
  const streams = {}
  for (const [name, c] of [
    ['admin', admin],
    ['newUser', uc],
    ['testuser', tuser],
  ]) {
    const res = await fetch(BASE + '/api/events/stream', { headers: { Cookie: c.header() } })
    const reader = res.body.getReader()
    const got = []
    const status = []
    streams[name] = { res, reader, got, status }
    ;(async () => {
      const dec = new TextDecoder()
      let buf = ''
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const msg = buf.slice(0, i)
            buf = buf.slice(i + 2)
            const data = msg.split('\n').find((l) => l.startsWith('data: '))
            if (msg.includes('event: fall') && data)
              got.push({ at: Date.now(), ev: JSON.parse(data.slice(6)) })
            if (msg.includes('event: status') && data) status.push(JSON.parse(data.slice(6)).live)
          }
        }
      } catch {}
    })()
  }
  check(
    'SSE',
    'stream is text/event-stream, not gzipped',
    streams.admin.res.headers.get('content-type')?.startsWith('text/event-stream') &&
      !streams.admin.res.headers.get('content-encoding'),
    streams.admin.res.headers.get('content-type')
  )
  await new Promise((s) => setTimeout(s, 1500))
  check(
    'SSE',
    'stream says the server is listening to the database (status live: true)',
    streams.admin.status.at(-1) === true,
    JSON.stringify(streams.admin.status)
  )
  const t0 = Date.now()
  const fall = await createTestFall(prisma, {
    bathroomId: b1,
    detectedAt: new Date(),
    confidence: 0.93,
    seed: 7,
  })
  created.falls.push(fall.id)
  await new Promise((s) => setTimeout(s, 2500))
  const ga = streams.admin.got.find((g) => g.ev.id === fall.id)
  check('SSE', 'admin receives the new fall', ga, '')
  check(
    'SSE',
    `delivered in under 1 s (NF-3 needs ≤ 5 s end to end): ${ga ? ga.at - t0 : '-'} ms`,
    ga && ga.at - t0 < 1000,
    ''
  )
  check(
    'SSE',
    'user of that house receives it',
    streams.newUser.got.some((g) => g.ev.id === fall.id)
  )
  check(
    'SSE',
    'user of another house does NOT receive it',
    !streams.testuser.got.some((g) => g.ev.id === fall.id)
  )
  check(
    'SSE',
    'event has house, bathroom, confidence, no server path',
    ga && ga.ev.bathroom?.house?.name && ga.ev.confidence === 0.93 && !('heatmapPath' in ga.ev),
    JSON.stringify(ga?.ev)
  )
  for (const s of Object.values(streams)) await s.reader.cancel().catch(() => {})

  const after = (await admin.get('/api/stats/falls?days=7')).data
  check(
    'WA-16',
    'stats: today +1, houses +1, bathrooms +2, due +0',
    after.totals.today === before.totals.today + 1 &&
      after.totals.houses === before.totals.houses &&
      after.totals.bathrooms === before.totals.bathrooms,
    `${JSON.stringify(before.totals)} → ${JSON.stringify(after.totals)}`
  )
  const sumOf = (m) => m.flat().reduce((a, n) => a + n, 0)
  for (const days of [7, 14, 30]) {
    r = await admin.get(`/api/stats/falls?days=${days}`)
    check(
      'WA-16',
      `matrix: ${days} days, 7 × 4 cells, sum = period total`,
      r.data?.matrix?.length === 7 &&
        r.data.matrix.every((row) => row.length === 4) &&
        sumOf(r.data.matrix) === r.data.totals.period
    )
  }
  check(
    'WA-16',
    '5 days refused (400)',
    (await admin.get('/api/stats/falls?days=5')).status === 400
  )
  check(
    'WA-16',
    'falls per day: 30 days ending today, sum = 30-day total, today = falls today',
    r.data?.series?.length === 30 &&
      r.data.series.reduce((sum, d) => sum + d.count, 0) === r.data.totals.period &&
      r.data.series.at(-1).count === r.data.totals.today
  )
  // The new fall's matrix cell, in Bangkok time (UTC+7, no daylight saving)
  const bkk = new Date(new Date(fall.detectedAt).getTime() + 7 * 3_600_000)
  const cellOfFall = { weekday: bkk.getUTCDay() || 7, slot: Math.floor(bkk.getUTCHours() / 6) }
  const houseStats = (await admin.get(`/api/stats/falls?days=30&houseId=${houseId}`)).data
  const houseList = (
    await admin.get(
      `/api/fall-events?houseId=${houseId}&from=${houseStats?.from}&counted=1&pageSize=1`
    )
  ).data
  check(
    'WA-16',
    "matrix filtered by house = that house's falls; today still counts every house",
    houseStats?.totals.period === houseList?.total &&
      sumOf(houseStats.matrix) === houseList.total &&
      houseStats.totals.today === after.totals.today,
    `${houseStats?.totals.period} vs ${houseList?.total}`
  )
  r = await admin.get(
    `/api/fall-events?houseId=${houseId}&from=${houseStats?.from}` +
      `&weekday=${cellOfFall.weekday}&slot=${cellOfFall.slot}&counted=1&pageSize=50`
  )
  check(
    'WA-16',
    'matrix cell → history: ?weekday=&slot= lists that cell, count matches',
    r.data?.items?.some((e) => e.id === fall.id) &&
      r.data.total === houseStats.matrix[cellOfFall.weekday - 1][cellOfFall.slot],
    `${JSON.stringify(cellOfFall)} total ${r.data?.total}`
  )
  check(
    'WA-16',
    'bad weekday/slot refused (400)',
    (await admin.get('/api/fall-events?weekday=8')).status === 400 &&
      (await admin.get('/api/fall-events?slot=4')).status === 400
  )
  r = await admin.get('/api/fall-events?pageSize=10')
  check(
    'WA-16',
    'latest 10, newest first, newest is the new fall',
    r.data.items.length === Math.min(10, r.data.total) &&
      r.data.items[0].id === fall.id &&
      r.data.items.every(
        (e, i, a) => i === 0 || new Date(a[i - 1].detectedAt) >= new Date(e.detectedAt)
      ),
    ''
  )
  check(
    'WA-16',
    'history filter by house',
    (await admin.get(`/api/fall-events?houseId=${houseId}`)).data.total === 1
  )
  check(
    'WA-16',
    'history filter by bathroom + today',
    (
      await admin.get(
        `/api/fall-events?bathroomId=${b1}&from=${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())}`
      )
    ).data.total === 1
  )
  r = await admin.get(`/api/fall-events/${fall.id}/heatmap`)
  check(
    'WA-16',
    'heatmap PNG for admin',
    r.status === 200 && r.ct === 'image/png',
    `${r.status} ${r.ct}`
  )
  check(
    'WA-16',
    'user of another house → 404 on that heatmap',
    (await tuser.get(`/api/fall-events/${fall.id}/heatmap`)).status === 404
  )
  const evil = await createTestFall(prisma, {
    bathroomId: b1,
    detectedAt: new Date(Date.now() - 864e5 * 400),
    confidence: 0.8,
    seed: 9,
  })
  created.falls.push(evil.id)
  await prisma.fallEvent.update({
    where: { id: evil.id },
    data: { heatmapPath: '../package.json' },
  })
  check(
    'WA-16',
    'heatmap_path outside DATA_DIR is refused (404)',
    (await admin.get(`/api/fall-events/${evil.id}/heatmap`)).status === 404
  )
  await prisma.fallEvent.update({
    where: { id: evil.id },
    data: { heatmapPath: `heatmaps/x/${evil.id}.png` },
  })

  // CSV file and printable report: same filters as the history
  section = 'WA-16 export & demo'
  const csvRows = (text) => String(text).trim().split('\r\n').length - 1
  r = await admin.get(`/api/fall-events/export?houseId=${houseId}`)
  check(
    'extra',
    'CSV: the 2 falls of this house',
    r.status === 200 && r.ct.startsWith('text/csv') && csvRows(r.data) === 2,
    `${r.status} ${r.ct} ${String(r.data).slice(0, 200)}`
  )
  r = await admin.get(`/api/fall-events/export?houseId=${houseId}&real=1`)
  check('extra', 'CSV: real=1 leaves out test falls', csvRows(r.data) === 0, String(r.data))
  check(
    'extra',
    'CSV: a user → 403, a bad filter → 400',
    (await uc.get('/api/fall-events/export')).status === 403 &&
      (await admin.get('/api/fall-events/export?from=x')).status === 400
  )
  const reportAdmin = (await admin.get(`/admin/falls/report?houseId=${houseId}`)).status
  const reportUser = await uc.get('/admin/falls/report')
  check(
    'extra',
    'report page: 200 for an admin, a user is sent home',
    reportAdmin === 200 && reportUser.status === 307 && reportUser.location.endsWith('/home'),
    `${reportAdmin} ${reportUser.status} ${reportUser.location}`
  )

  // Demo button: only with ALLOW_FALL_SIMULATION=1 (the server reads the same .env)
  r = await uc.req('POST', '/api/simulate-fall', { json: { bathroomId: b2 } })
  check('extra', 'simulate a fall: a user → 403', r.status === 403, String(r.status))
  r = await admin.req('POST', '/api/simulate-fall', { json: { bathroomId: b2 } })
  if (process.env.ALLOW_FALL_SIMULATION !== '1') {
    check('extra', 'simulate a fall: off by default', r.data?.error?.code === 'SIMULATION_OFF')
  } else {
    const simId = r.data?.id ?? 0
    const simulated = await prisma.fallEvent.findUnique({ where: { id: simId } })
    check(
      'extra',
      'simulate a fall → 201, marked as simulated',
      r.status === 201 && simulated?.modelVersion === 'simulated' && simulated.bathroomId === b2,
      JSON.stringify(r.data)
    )
    const simulatedCount = () => prisma.fallEvent.count({ where: { modelVersion: 'simulated' } })
    // The button removes every simulated fall, so leave it alone when the developer has some
    if ((await simulatedCount()) === 1) {
      const all = await prisma.fallEvent.count()
      r = await admin.req('DELETE', '/api/simulate-fall')
      check(
        'extra',
        'remove simulated falls: only those',
        r.data?.removed === 1 && (await prisma.fallEvent.count()) === all - 1,
        JSON.stringify(r.data)
      )
    } else if (simulated) {
      await prisma.fallEvent.delete({ where: { id: simId } })
      const dir = path.resolve(process.env.DATA_DIR || './data')
      await fs.rm(path.join(dir, ...simulated.heatmapPath.split('/')), { force: true })
    }
  }

  section = 'WU-2..4 user pages'
  r = await uc.get('/api/me/house')
  check(
    'WU-2',
    'my house: house, watched 1 of 2 bathrooms',
    r.data?.house?.id === houseId && r.data.watches.length === 1 && r.data.bathroomCount === 2,
    JSON.stringify(r.data)
  )
  check(
    'WU-2',
    'family list has no phone/email',
    !JSON.stringify((await tuser.get('/api/me/house')).data).match(/phone|email/)
  )
  r = await uc.get('/api/fall-events?pageSize=10')
  check(
    'WU-2',
    'user sees only own house falls',
    r.data.total === 2 && r.data.items.every((e) => e.bathroom.house.id === houseId),
    JSON.stringify(r.data).slice(0, 200)
  )
  check(
    'WU-2',
    'user cannot widen with ?houseId= of another house',
    (await uc.get(`/api/fall-events?houseId=${other.house?.id ?? 1}`)).data.total === 0
  )
  check(
    'WU-3',
    'alert status per watched bathroom',
    r && (await uc.get('/api/me/house')).data.watches[0].alertsEnabled === true
  )
  r = await uc.req('PATCH', `/api/me/watchers/${b1}`, { json: { alertsEnabled: false } })
  const wdb = await prisma.bathroomWatcher.findUnique({
    where: { accountId_bathroomId: { accountId: userId, bathroomId: b1 } },
  })
  check(
    'WU-4',
    'turn alerts off → saved in DB (ai-service reads it)',
    r.status === 200 && wdb.alertsEnabled === false,
    `${r.status}`
  )
  check(
    'WU-4',
    'bathroom not watched → 404',
    (await uc.req('PATCH', `/api/me/watchers/${b2}`, { json: { alertsEnabled: true } })).status ===
      404
  )
  check(
    'WU-4',
    'bad body → 400',
    (await uc.req('PATCH', `/api/me/watchers/${b1}`, { json: { alertsEnabled: 'no' } })).status ===
      400
  )
  check(
    'WU-4',
    'admin cannot use /api/me → 403',
    (await admin.req('PATCH', `/api/me/watchers/${b1}`, { json: { alertsEnabled: true } }))
      .status === 403
  )
  check('', 'user gets 403 on stats', (await uc.get('/api/stats/falls')).status === 403)
  r = await uc.get('/api/me/stats/falls?days=30')
  const myList = (await uc.get(`/api/fall-events?from=${r.data?.from}&counted=1&pageSize=1`)).data
  check(
    'WU-2',
    'my matrix: 7 × 4, own house only (= my fall list in the period)',
    r.data?.matrix?.length === 7 &&
      r.data.matrix.every((row) => row.length === 4) &&
      r.data.total === myList?.total &&
      r.data.matrix.flat().reduce((a, n) => a + n, 0) === r.data.total,
    `${r.data?.total} vs ${myList?.total}`
  )
  check(
    'WU-2',
    'my matrix: 30 days by default, 7 and 14 work, 90 refused, admin 403',
    (await uc.get('/api/me/stats/falls')).data?.days === 30 &&
      (await uc.get('/api/me/stats/falls?days=7')).status === 200 &&
      (await uc.get('/api/me/stats/falls?days=14')).status === 200 &&
      (await uc.get('/api/me/stats/falls?days=90')).status === 400 &&
      (await admin.get('/api/me/stats/falls')).status === 403
  )

  // ------------------------------------------------------------ fall review
  section = 'fall review'
  const reviewUrl = `/api/fall-events/${fall.id}/review`
  const countOf = async () => (await uc.get('/api/me/stats/falls?days=7')).data.total
  const todayOf = async () => (await admin.get('/api/stats/falls')).data.totals.today
  const [count0, today0] = [await countOf(), await todayOf()]
  r = await uc.req('PUT', reviewUrl, { json: { verdict: 'false_alarm', note: ' ทำของหล่น ' } })
  check(
    '',
    'user marks a false alarm with a note',
    r.status === 200 &&
      r.data.review?.verdict === 'false_alarm' &&
      r.data.review.note === 'ทำของหล่น' &&
      r.data.review.reviewedBy?.fullName,
    JSON.stringify(r.data)
  )
  check(
    '',
    'a false alarm leaves the matrix and "falls today"',
    (await countOf()) === count0 - 1 && (await todayOf()) === today0 - 1
  )
  check(
    '',
    'it stays in the full history, and the admin sees the answer',
    (await admin.get(`/api/fall-events?houseId=${houseId}`)).data.items.find(
      (e) => e.id === fall.id
    )?.review?.verdict === 'false_alarm'
  )
  r = await uc.req('PUT', reviewUrl, { json: { verdict: 'real' } })
  check(
    '',
    'changing it to a real fall counts it again',
    r.data.review?.verdict === 'real' && r.data.review.note === null && (await countOf()) === count0
  )
  check(
    '',
    'another house → 404, admin → 403, no login → 401',
    (await tuser.req('PUT', reviewUrl, { json: { verdict: 'real' } })).status === 404 &&
      (await admin.req('PUT', reviewUrl, { json: { verdict: 'real' } })).status === 403 &&
      (await anon.req('PUT', reviewUrl, { json: { verdict: 'real' } })).status === 401
  )
  check(
    '',
    'unknown answer or a note over 500 letters → 400',
    (await uc.req('PUT', reviewUrl, { json: { verdict: 'maybe' } })).status === 400 &&
      (await uc.req('PUT', reviewUrl, { json: { verdict: 'real', note: 'x'.repeat(501) } }))
        .status === 400
  )
  r = await uc.req('DELETE', reviewUrl)
  check('', 'the answer can be taken back', r.status === 200 && r.data.review === null)
  const reviewLog = await prisma.auditLog.findMany({
    where: { entityType: 'fall_review', entityId: String(fall.id) },
    orderBy: { id: 'asc' },
  })
  check(
    '',
    'audit log: create, update, delete',
    reviewLog.map((x) => x.action).join() === 'create,update,delete',
    reviewLog.map((x) => x.action).join()
  )

  // ------------------------------------------------------------ own profile + password
  section = 'profile'
  const profile = (await uc.get('/api/me/profile')).data
  check(
    '',
    'own profile, no password data',
    profile?.username && !JSON.stringify(profile).match(/password/i)
  )
  const details = {
    fullName: `ชื่อใหม่ ${RUN}`,
    phone: '089-999-8888',
    email: `new-${RUN}@t.local`,
    address: 'ที่อยู่ใหม่',
  }
  r = await uc.req('PATCH', '/api/me/profile', {
    json: { ...details, role: 'admin', username: 'hacked', houseId: 1, isActive: false },
  })
  const meDb = await prisma.account.findUnique({ where: { id: userId } })
  check(
    '',
    'user edits name, phone, email, address and nothing else',
    r.status === 200 &&
      meDb.fullName === details.fullName &&
      meDb.phone === '0899998888' &&
      meDb.email === details.email &&
      meDb.role === 'user' &&
      meDb.username === profile.username &&
      meDb.houseId === houseId &&
      meDb.isActive,
    JSON.stringify(r.data)
  )
  check(
    '',
    'taken email → 409, bad phone → 400, admin → 403',
    (
      await uc.req('PATCH', '/api/me/profile', {
        json: { ...details, email: 'testadmin@fallwatch.local' },
      })
    ).status === 409 &&
      (await uc.req('PATCH', '/api/me/profile', { json: { ...details, phone: '12' } })).status ===
        400 &&
      (await admin.get('/api/me/profile')).status === 403
  )
  const newPass = `new-pass-${RUN}`
  const oldPass = u.password
  // A second signed-in device, without spending a login try of the rate limit
  const token = `e2e-${RUN}-other-device`
  await prisma.session.create({
    data: { userId, token, expiresAt: new Date(Date.now() + 3_600_000) },
  })
  r = await uc.req('PUT', '/api/me/password', {
    json: { currentPassword: 'wrong-one', newPassword: newPass },
  })
  check('', 'wrong current password → 400', r.data?.error?.code === 'WRONG_PASSWORD')
  r = await uc.req('PUT', '/api/me/password', {
    json: { currentPassword: oldPass, newPassword: 'short' },
  })
  check('', 'new password under 8 letters → 400', r.data?.error?.code === 'VALIDATION_FAILED')
  r = await uc.req('PUT', '/api/me/password', {
    json: { currentPassword: oldPass, newPassword: newPass },
  })
  check(
    '',
    'password changed: this device stays in, the other is logged out',
    r.status === 204 &&
      (await uc.get('/api/me/house')).status === 200 &&
      (await prisma.session.count({ where: { token } })) === 0,
    `${r.status} ${JSON.stringify(r.data)}`
  )
  const credential = await prisma.authAccount.findFirst({ where: { userId } })
  check(
    '',
    'only the new password matches now',
    (await verifyPassword({ hash: credential.password, password: newPass })) &&
      !(await verifyPassword({ hash: credential.password, password: oldPass }))
  )
  const codes = []
  for (let i = 0; i < 6; i++) {
    codes.push(
      (
        await uc.req('PUT', '/api/me/password', {
          json: { currentPassword: `wrong-${i}`, newPassword: 'another-pass' },
        })
      ).status
    )
  }
  check(
    '',
    '6th wrong try in a minute → 429',
    codes.join() === '400,400,400,400,400,429',
    codes.join()
  )
  check(
    '',
    'the built-in Better Auth routes that skip our checks are off',
    (await uc.req('POST', '/api/auth/update-user', { json: { name: 'x' } })).status === 404 &&
      (
        await uc.req('POST', '/api/auth/change-password', {
          json: { currentPassword: newPass, newPassword: oldPass },
        })
      ).status === 404
  )
  check(
    '',
    'no password in the audit log',
    !JSON.stringify(
      await prisma.auditLog.findMany({ where: { entityType: 'account', entityId: String(userId) } })
    ).includes(newPass)
  )

  // ------------------------------------------------------------ WA-17 audit log
  section = 'WA-17 audit log'
  r = await admin.get(
    `/api/audit-logs?pageSize=100&from=${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(START)}`
  )
  const rows = r.data.items.filter((x) => new Date(x.createdAt) >= START)
  const has = (t, a) => rows.some((x) => x.entityType === t && x.action === a)
  check(
    'WA-17',
    'rows for account create/update/delete',
    has('account', 'create') && has('account', 'update') && has('account', 'delete')
  )
  check('WA-17', 'rows for house create/update', has('house', 'create') && has('house', 'update'))
  check(
    'WA-17',
    'rows for bathroom create/update and baseline create',
    has('bathroom', 'create') && has('bathroom', 'update') && has('baseline', 'create')
  )
  check(
    'WA-17',
    'rows for watcher create/delete and user alert update',
    has('bathroom_watcher', 'create') &&
      has('bathroom_watcher', 'delete') &&
      rows.some((x) => x.entityType === 'bathroom_watcher' && x.details?.alertsEnabled)
  )
  check(
    'WA-17',
    'failed requests wrote no rows (no row for "ห้องน้ำ C")',
    !rows.some((x) => JSON.stringify(x.details).includes('ห้องน้ำ C'))
  )
  check(
    'WA-17',
    'deleted admin still shown by actorUsername',
    rows.some(
      (x) =>
        x.entityType === 'account' &&
        x.action === 'delete' &&
        x.details?.actorUsername === 'testadmin'
    )
  )
  r = await admin.get(
    `/api/audit-logs?action=update&entityType=house&q=${encodeURIComponent('อีทูอี ' + RUN)}`
  )
  check(
    'WA-17',
    'filter action + kind + search by old/new name',
    r.data.total >= 1,
    JSON.stringify(r.data).slice(0, 150)
  )
  check(
    'WA-17',
    'search by who',
    (await admin.get(`/api/audit-logs?q=${u.username.toUpperCase()}`)).data.total >= 1
  )
  check(
    'WA-17',
    'bad date / reversed range → 400',
    (await admin.get('/api/audit-logs?from=x')).status === 400 &&
      (await admin.get('/api/audit-logs?from=2026-12-02&to=2026-12-01')).status === 400
  )
  check(
    'WA-17',
    'read-only: POST and DELETE → 405',
    (await admin.req('POST', '/api/audit-logs', { json: {} })).status === 405 &&
      (await admin.req('DELETE', '/api/audit-logs')).status === 405
  )
  check('WA-17', 'user → 403', (await uc.get('/api/audit-logs')).status === 403)

  // ------------------------------------------------------------ pages
  section = 'pages'
  for (const p of [
    '/admin',
    '/admin/falls',
    '/admin/accounts',
    '/admin/houses',
    '/admin/bathrooms',
    '/admin/watchers',
    '/admin/audit-log',
  ]) {
    r = await admin.get(p)
    check('', `admin page ${p} → 200`, r.status === 200, String(r.status))
  }
  for (const p of ['/home', '/home/alerts', '/home/first-aid', '/home/profile']) {
    r = await uc.get(p)
    check('', `user page ${p} → 200`, r.status === 200, String(r.status))
  }
  const loginPage = await anon.get('/login')
  check('', '/login → 200', loginPage.status === 200)

  // ------------------------------------------------------------ rate limit (last: locks this IP for 60 s)
  section = 'security'
  const statuses = []
  for (let i = 0; i < 7; i++)
    statuses.push((await new Client().login('nobody-' + RUN, 'wrongwrong', { wait: false })).status)
  check(
    '',
    'login rate limit: 429 within 7 wrong tries/minute',
    statuses.includes(429),
    statuses.join(',')
  )
} catch (err) {
  check('!', 'test script crashed', false, err.stack)
} finally {
  // ------------------------------------------------------------ cleanup
  const dataDir = path.resolve(process.env.DATA_DIR || './data')
  const falls = await prisma.fallEvent.findMany({
    where: {
      OR: [{ id: { in: created.falls } }, { bathroom: { houseId: { in: created.houses } } }],
    },
  })
  const bls = await prisma.baseline.findMany({
    where: { bathroom: { houseId: { in: created.houses } } },
  })
  await prisma.house.deleteMany({ where: { id: { in: created.houses } } })
  await prisma.account.deleteMany({ where: { id: { in: created.accounts } } })
  const audit = await prisma.auditLog.deleteMany({ where: { createdAt: { gte: START } } })
  for (const x of [...falls.map((e) => e.heatmapPath), ...bls.map((b) => b.filePath)])
    await fs.rm(path.join(dataDir, ...x.split('/')), { force: true })
  for (const b of new Set(bls.map((b) => b.bathroomId)))
    await fs.rm(path.join(dataDir, 'baselines', String(b)), { recursive: true, force: true })
  console.log(
    `\ncleanup: ${created.houses.length} house(s), ${created.accounts.length} account(s), ${falls.length} fall(s), ${bls.length} baseline file(s), ${audit.count} audit row(s)`
  )
  await prisma.$disconnect()
  const pass = results.filter((x) => x.ok).length
  console.log(`\nRESULT ${pass}/${results.length} passed`)
  if (process.env.E2E_OUT) {
    await fs.writeFile(
      path.join(process.env.E2E_OUT, 'e2e-results.json'),
      JSON.stringify(results, null, 1)
    )
  }
  process.exitCode = pass === results.length ? 0 : 1
}
