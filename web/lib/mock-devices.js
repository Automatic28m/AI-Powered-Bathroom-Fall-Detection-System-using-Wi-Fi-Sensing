// MOCK Tx/Rx device status for the admin bathrooms page. Nothing here is measured: every
// number is made up in the browser. The gateway does not report device status yet. When it
// does, feed the real values into this store and drop `step`, `setMode` and SCENARIOS;
// the components only use getDevice, statusOf and subscribe.

/** @typedef {'ok' | 'warn' | 'bad' | 'unknown'} DeviceState */
/** @typedef {'ok' | 'weak' | 'txdown' | 'rxdown'} Scenario */

/**
 * @typedef {object} Device
 * @property {Scenario} mode
 * @property {number} channel  Wi-Fi channel
 * @property {number} hz  packets per second that Rx gets from Tx
 * @property {number | null} rssi  dBm
 * @property {number} loss  packet loss, %
 * @property {number} lastInfo  last heartbeat from Rx (ms)
 * @property {number} lastPacket  last Tx frame that Rx received (ms)
 * @property {number[]} history  Hz, one value per second, oldest first
 */

export const TARGET_HZ = 100
export const HISTORY_SECONDS = 60
const TICK_MS = 250
const RX_TIMEOUT_MS = 6000
const PACKET_TIMEOUT_MS = 3000

/** @type {{ mode: Scenario, label: string }[]} */
export const SCENARIOS = [
  { mode: 'ok', label: 'ปกติ' },
  { mode: 'weak', label: 'สัญญาณอ่อน' },
  { mode: 'txdown', label: 'Tx ขาด' },
  { mode: 'rxdown', label: 'Rx ขาด' },
]

// What the first rooms start with, so that every colour shows up in the list
/** @type {{ mode: Scenario, channel: number }[]} */
const STARTS = [
  { mode: 'ok', channel: 6 },
  { mode: 'weak', channel: 6 },
  { mode: 'txdown', channel: 11 },
  { mode: 'ok', channel: 1 },
]

const SIGNAL = {
  ok: { hz: 99.2, jitter: 1.1, rssi: -52, loss: [0.3, 1.6] },
  weak: { hz: 72, jitter: 9, rssi: -76, loss: [9, 19] },
}

/** @param {number} min @param {number} max */
const random = (min, max) => min + Math.random() * (max - min)
/** @param {number} hz */
const clampHz = (hz) => Math.max(0, Math.min(TARGET_HZ, hz))
/** @param {Scenario} mode */
const signalOf = (mode) => (mode === 'ok' || mode === 'weak' ? SIGNAL[mode] : null)

/** @type {Map<number, Device>} */
const devices = new Map()
/** @type {Map<() => void, number>} listener → call it every n ticks */
const listeners = new Map()
/** @type {ReturnType<typeof setInterval> | undefined} */
let timer
let ticks = 0

/**
 * @param {number} bathroomId
 * @returns {Device}
 */
export function getDevice(bathroomId) {
  let device = devices.get(bathroomId)
  if (!device) {
    const { mode, channel } = STARTS[(bathroomId - 1) % STARTS.length]
    const signal = signalOf(mode)
    const now = Date.now()
    device = {
      mode,
      channel,
      hz: signal?.hz ?? 0,
      rssi: signal?.rssi ?? null,
      loss: signal?.loss[0] ?? 100,
      lastInfo: now,
      lastPacket: signal ? now : now - 47000,
      history: Array.from({ length: HISTORY_SECONDS }, () =>
        signal ? clampHz(signal.hz + random(-signal.jitter, signal.jitter)) : 0
      ),
    }
    devices.set(bathroomId, device)
  }
  return device
}

/** @param {number} bathroomId @param {Scenario} mode */
export function setMode(bathroomId, mode) {
  getDevice(bathroomId).mode = mode
}

/**
 * Colours of the link, Tx and Rx. Tx is only seen through Rx, so when Rx is silent the
 * state of Tx is unknown, not "down".
 * @param {Device} device
 * @returns {{ link: DeviceState, tx: DeviceState, rx: DeviceState, flowing: boolean }}
 */
export function statusOf(device, now = Date.now()) {
  if (now - device.lastInfo >= RX_TIMEOUT_MS) {
    return { link: 'bad', tx: 'unknown', rx: 'bad', flowing: false }
  }
  if (now - device.lastPacket >= PACKET_TIMEOUT_MS) {
    return { link: 'bad', tx: 'bad', rx: 'ok', flowing: false }
  }
  const clean = device.loss < 5 && device.rssi !== null && device.rssi > -70
  const fast = device.hz >= 90
  return {
    link: device.hz < 50 ? 'bad' : fast && clean ? 'ok' : 'warn',
    tx: fast ? 'ok' : 'warn',
    rx: clean ? 'ok' : 'warn',
    flowing: true,
  }
}

/** @param {Device} device @param {number} now */
function step(device, now) {
  if (device.mode === 'rxdown') return
  device.lastInfo = now
  const signal = signalOf(device.mode)
  if (!signal) {
    device.hz = 0
    device.rssi = null
    device.loss = 100
    return
  }
  const target = signal.hz + random(-signal.jitter, signal.jitter)
  device.hz = clampHz(device.hz * 0.6 + target * 0.4)
  device.rssi = Math.round(signal.rssi + random(-3, 3))
  device.loss = random(signal.loss[0], signal.loss[1])
  device.lastPacket = now
}

function tick() {
  const now = Date.now()
  ticks += 1
  const newSecond = ticks % (1000 / TICK_MS) === 0
  devices.forEach((device) => {
    step(device, now)
    if (newSecond) {
      const hz = statusOf(device, now).flowing ? device.hz : 0
      device.history = [...device.history.slice(1), hz]
    }
  })
  listeners.forEach((every, listener) => ticks % every === 0 && listener())
}

/**
 * Calls `listener` about every `ms`. The simulation only runs while someone listens.
 * @param {() => void} listener
 * @param {number} ms  a multiple of 250
 * @returns {() => void} stop listening
 */
export function subscribe(listener, ms) {
  listeners.set(listener, Math.max(1, Math.round(ms / TICK_MS)))
  timer ??= setInterval(tick, TICK_MS)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

/**
 * Made-up Tx BSSID: the Rx MAC with its fifth byte changed, so it never equals the Rx MAC
 * of the next room
 * @param {string} rxMac
 */
export function mockTxMac(rxMac) {
  const bytes = rxMac.split(':')
  bytes[4] = ((parseInt(bytes[4], 16) + 0x10) % 256).toString(16).padStart(2, '0')
  return bytes.join(':')
}
