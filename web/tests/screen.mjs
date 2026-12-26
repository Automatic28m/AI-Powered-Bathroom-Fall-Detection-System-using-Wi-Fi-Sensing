// Checks what the pages SHOW for the project scope (chapter 1, 1.3.6). e2e.mjs only talks to
// the APIs, so it cannot see a column or a number that was dropped from the screen.
//
//   1. Start the app and seed the test accounts, as for e2e.mjs
//   2. npm run test:screen      (needs Edge or Chrome; CHROME_PATH=... for another place)
//
// It only reads. Not right after e2e.mjs: that locks login for a minute.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000'
const BROWSER = [
  process.env.CHROME_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && fs.existsSync(p))
if (!BROWSER) {
  console.error('No Edge or Chrome found: set CHROME_PATH.')
  process.exit(1)
}

const results = []
function check(id, name, ok, info = '') {
  results.push(Boolean(ok))
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} ${name}${ok ? '' : '  → ' + info}`)
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fallsense-screen-'))
const browser = spawn(
  BROWSER,
  ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] }
)
const address = await new Promise((done) => {
  let text = ''
  browser.stderr.on('data', (d) => {
    text += d
    const found = text.match(/ws:\/\/\S+/)
    if (found) done(found[0])
  })
})
const socket = new WebSocket(address)
await new Promise((done) => (socket.onopen = done))
const waiting = new Map()
socket.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (!m.id) return
  const [done, fail] = waiting.get(m.id)
  waiting.delete(m.id)
  if (m.error) fail(new Error(m.error.message))
  else done(m.result)
}
let lastId = 0
const send = (method, params, sessionId) =>
  new Promise((done, fail) => {
    waiting.set(++lastId, [done, fail])
    socket.send(JSON.stringify({ id: lastId, method, params, sessionId }))
  })

/** A signed-in tab with its own cookies */
async function signIn(username) {
  const { browserContextId } = await send('Target.createBrowserContext')
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  await send(
    'Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
    sessionId
  )
  const run = async (expression) => {
    const r = await send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    )
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description)
    return r.result.value
  }
  /** Until `expression` is true, or 20 s: the checks then say what is missing */
  const until = async (expression) => {
    for (let i = 0; i < 80; i++) {
      if (await run(expression).catch(() => false)) return
      await sleep(250)
    }
  }
  const open = async (p, ready) => {
    await send('Page.navigate', { url: BASE + p }, sessionId)
    await until(`location.pathname === ${JSON.stringify(p)} && !!(${ready})`)
  }
  const api = (p) => run(`fetch(${JSON.stringify(p)}).then((r) => r.json())`)
  await open('/login', `document.querySelector('form')`)
  const status = await run(`fetch('/api/auth/sign-in/username', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: ${JSON.stringify(username)}, password: '123456789' }),
  }).then((r) => r.status)`)
  if (status !== 200) throw new Error(`login as ${username}: ${status}`)
  return { run, open, api }
}

// Rows with data, not the grey ones shown while loading
const ROWS = `document.querySelectorAll('.fall-cards tbody td[data-label="ความเชื่อมั่น AI"]').length`
/** The table asks for 10 or more, and shows them when there are that many */
async function latestFalls(id, tab) {
  const { total } = await tab.api('/api/fall-events?page=1&pageSize=1')
  const rows = await tab.run(ROWS)
  const asked = await tab.run(`Math.max(0, ...performance.getEntriesByType('resource')
    .filter((e) => e.name.includes('/api/fall-events?'))
    .map((e) => Number(new URL(e.name).searchParams.get('pageSize'))))`)
  check(
    id,
    'the latest 10 falls or more',
    asked >= 10 && rows >= Math.min(10, total),
    `asked for ${asked}, ${rows} rows of ${total}`
  )
}

async function adminPages() {
  const tab = await signIn('testadmin')
  await tab.open('/admin', ROWS)
  await latestFalls('WA-16', tab)
  await tab.open('/admin/bathrooms', `document.querySelector('td[data-label="Rx MAC"]')`)
  const added = await tab.run(
    `[...document.querySelectorAll('td[data-label="วันเวลาที่เพิ่ม"]')].map((c) => c.innerText)`
  )
  check(
    'WA-10',
    'each bathroom shows the date and time it was added',
    added.length > 0 && added.every((t) => /\d{2}:\d{2}/.test(t)),
    JSON.stringify(added)
  )
}

async function userPages() {
  const tab = await signIn('testuser')
  await tab.open('/home', `${ROWS} && document.body.innerText.includes('ห้องน้ำที่ติดตาม')`)
  await latestFalls('WU-2', tab)
  const me = await tab.api('/api/me/house')
  const cards = await tab.run(
    `[...document.querySelectorAll('.hub-side-card')].map((c) => c.innerText)`
  )
  const card = cards.find((t) => t.includes('สมาชิกในบ้าน')) ?? ''
  check(
    'WU-2',
    'the number of relatives in the house, also when it is 0',
    card.includes(`${me.members.length} คน`),
    card || 'no card'
  )
  const text = await tab.run('document.body.innerText')
  check('WU-2', 'the number of watched bathrooms', text.includes(`${me.watches.length} ห้อง`))
}

try {
  for (const r of await Promise.allSettled([adminPages(), userPages()]))
    if (r.status === 'rejected') check('!', 'test script crashed', false, r.reason.stack)
} finally {
  const closed = new Promise((done) => browser.once('exit', done))
  await send('Browser.close').catch(() => {})
  await Promise.race([closed, sleep(5000)])
  await sleep(500)
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  } catch {
    // Windows may still hold a file: it is in the temp folder
  }
}
const pass = results.filter(Boolean).length
console.log(`\nRESULT ${pass}/${results.length} passed`)
process.exit(pass === results.length ? 0 : 1)
