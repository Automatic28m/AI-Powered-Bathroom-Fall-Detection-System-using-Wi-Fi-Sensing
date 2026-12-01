// Real-time falls (Design.md §5.2): ONE PostgreSQL connection per server runs
// `LISTEN fall_events`. The trigger on fall_events sends pg_notify('fall_events', id)
// on every INSERT; we load that event once and hand it to every open SSE stream
// (app/api/events/stream). Prisma can't LISTEN, so this uses `pg` directly.
//
// Server only. Kept on globalThis so dev hot reloads don't open a new connection each time.

import { EventEmitter } from 'node:events'
import pg from 'pg'
import { db } from '@/lib/db'
import { FALL_EVENT_SELECT } from '@/lib/fall-events'

const CHANNEL = 'fall_events'
const RECONNECT_MS = 5000

/**
 * @typedef {object} FallHub
 * @property {EventEmitter} emitter  emits 'fall' with a FallEventItem, 'status' with a boolean
 * @property {pg.Client | null} client
 * @property {boolean} listening  true while LISTEN fall_events is really active
 * @property {Promise<void> | null} connecting
 * @property {ReturnType<typeof setTimeout> | null} retry
 */

const g = /** @type {typeof globalThis & { fallHub?: FallHub }} */ (globalThis)

/** @returns {FallHub} */
function hub() {
  if (!g.fallHub) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(0) // one listener per open browser tab
    g.fallHub = { emitter, client: null, connecting: null, retry: null, listening: false }
  }
  // A hub kept from before a hot reload may not have this field yet
  if (typeof g.fallHub.listening !== 'boolean') g.fallHub.listening = Boolean(g.fallHub.client)
  return g.fallHub
}

/** @param {FallHub} h @param {boolean} value */
function setListening(h, value) {
  if (h.listening === value) return
  h.listening = value
  h.emitter.emit('status', value)
}

/** @param {FallHub} h */
function scheduleReconnect(h) {
  if (h.retry) return
  h.retry = setTimeout(() => {
    h.retry = null
    if (h.emitter.listenerCount('fall') > 0) connect(h)
  }, RECONNECT_MS)
}

/** @param {FallHub} h */
function connect(h) {
  if (h.client || h.connecting) return
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })

  client.on('notification', async (msg) => {
    if (msg.channel !== CHANNEL) return
    const id = Number(msg.payload)
    if (!Number.isInteger(id)) return
    try {
      const event = await db.fallEvent.findUnique({ where: { id }, select: FALL_EVENT_SELECT })
      if (event) h.emitter.emit('fall', event)
    } catch (err) {
      console.error('[fall-stream] could not load fall event', id, err)
    }
  })

  const drop = () => {
    if (h.client !== client) return
    h.client = null
    setListening(h, false)
    client.removeAllListeners()
    client.end().catch(() => {})
    scheduleReconnect(h)
  }
  client.on('error', (err) => {
    console.error('[fall-stream] LISTEN connection error:', err.message)
    drop()
  })
  client.on('end', drop)

  h.connecting = client
    .connect()
    .then(() => client.query(`LISTEN ${CHANNEL}`))
    .then(() => {
      h.client = client
      setListening(h, true)
    })
    .catch((err) => {
      console.error('[fall-stream] could not LISTEN:', err.message)
      setListening(h, false)
      client.end().catch(() => {})
      scheduleReconnect(h)
    })
    .finally(() => {
      h.connecting = null
    })
}

/**
 * Call `onFall` for every new fall event, and `onStatus` with whether the server
 * is really listening to the database (right away, then on every change). Without
 * LISTEN no fall can arrive, so the page must not show "live" then.
 * Opens the LISTEN connection on first use.
 * @param {(event: import('@/lib/fall-events').FallEventItem) => void} onFall
 * @param {(listening: boolean) => void} [onStatus]
 * @returns {() => void} unsubscribe
 */
export function subscribeFalls(onFall, onStatus) {
  const h = hub()
  h.emitter.on('fall', onFall)
  if (onStatus) {
    h.emitter.on('status', onStatus)
    onStatus(h.listening)
  }
  connect(h)
  return () => {
    h.emitter.off('fall', onFall)
    if (onStatus) h.emitter.off('status', onStatus)
  }
}
