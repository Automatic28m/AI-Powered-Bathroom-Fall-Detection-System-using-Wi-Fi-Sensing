'use client'

// One SSE connection per browser tab (GET /api/events/stream), shared by the
// alert banner, the topbar bell and the pages that refresh on a new fall.
// EventSource reconnects by itself; after a 401 (logged out) it stops.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const MAX_ALERTS = 20
const BANNER_MAX_AGE_MS = 10 * 60 * 1000

/**
 * @typedef {import('@/lib/fall-events').FallEventItem} FallEventItem
 * @typedef {object} FallAlerts
 * @property {FallEventItem[]} alerts  falls that arrived since the page opened, newest first
 * @property {boolean} live  new falls can reach this page right now (stream open + server listening)
 * @property {(id: number) => void} dismiss
 * @property {() => void} dismissAll
 * @property {(fn: (event: FallEventItem) => void) => () => void} subscribe
 */

const FallAlertsContext = createContext(/** @type {FallAlerts | null} */ (null))

/** @param {{ children: React.ReactNode }} props */
export function FallAlertsProvider({ children }) {
  const [alerts, setAlerts] = useState(/** @type {FallEventItem[]} */ ([]))
  const [live, setLive] = useState(false)
  const listeners = useRef(new Set())

  useEffect(() => {
    const source = new EventSource('/api/events/stream')
    // "live" needs both: this page's stream is open AND the server is listening to
    // the database (the `status` event). An open stream alone isn't enough.
    source.onerror = () => setLive(false)
    source.addEventListener('status', (e) => {
      try {
        setLive(JSON.parse(/** @type {MessageEvent} */ (e).data).live === true)
      } catch {
        setLive(false)
      }
    })
    source.addEventListener('fall', (e) => {
      /** @type {FallEventItem} */
      let event
      try {
        event = JSON.parse(/** @type {MessageEvent} */ (e).data)
      } catch {
        return
      }
      // Tables and charts always refresh. The banner only shows falls that just
      // happened, not old rows inserted late (e.g. a backfill or the test seed).
      if (Date.now() - new Date(event.detectedAt).getTime() < BANNER_MAX_AGE_MS) {
        setAlerts((list) => [event, ...list.filter((a) => a.id !== event.id)].slice(0, MAX_ALERTS))
      }
      listeners.current.forEach((fn) => fn(event))
    })
    return () => source.close()
  }, [])

  const dismiss = useCallback(
    (/** @type {number} */ id) => setAlerts((list) => list.filter((a) => a.id !== id)),
    []
  )
  const dismissAll = useCallback(() => setAlerts([]), [])
  const subscribe = useCallback((/** @type {(e: FallEventItem) => void} */ fn) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  const value = useMemo(
    () => ({ alerts, live, dismiss, dismissAll, subscribe }),
    [alerts, live, dismiss, dismissAll, subscribe]
  )
  return <FallAlertsContext.Provider value={value}>{children}</FallAlertsContext.Provider>
}

/** @returns {FallAlerts} */
export function useFallAlerts() {
  const ctx = useContext(FallAlertsContext)
  if (!ctx) throw new Error('useFallAlerts must be used inside <FallAlertsProvider>')
  return ctx
}

/**
 * Run `fn` whenever a new fall arrives (e.g. reload a table or chart).
 * @param {(event: FallEventItem) => void} fn
 */
export function useOnFall(fn) {
  const { subscribe } = useFallAlerts()
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => subscribe((event) => ref.current(event)), [subscribe])
}
