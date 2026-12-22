'use client'

// One SSE connection per browser tab (GET /api/events/stream), shared by the
// alert banner, the topbar bell and the pages that refresh on a new fall.
// EventSource reconnects by itself; after a 401 (logged out) it stops.
// A new fall also plays an alarm, shows a desktop notification and flashes the
// tab title (lib/alert-effects.js), so it's noticed on another tab too.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  flashTitleWhileHidden,
  notificationPermission,
  playAlarm,
  showFallNotification,
  SOUND_KEY,
  unlockAudioOnFirstGesture,
} from '@/lib/alert-effects'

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
 * @property {boolean} soundOn  play an alarm on a new fall
 * @property {() => void} toggleSound
 * @property {'unsupported' | NotificationPermission} notifyPermission
 * @property {() => void} requestNotify  ask the browser for desktop notifications
 */

const FallAlertsContext = createContext(/** @type {FallAlerts | null} */ (null))

/** @param {{ children: React.ReactNode }} props */
export function FallAlertsProvider({ children }) {
  const [alerts, setAlerts] = useState(/** @type {FallEventItem[]} */ ([]))
  const [live, setLive] = useState(false)
  const listeners = useRef(new Set())
  const [soundOn, setSoundOn] = useState(true)
  const soundRef = useRef(true)
  const [notifyPermission, setNotifyPermission] = useState(
    /** @type {'unsupported' | NotificationPermission} */ ('unsupported')
  )

  // Settings live in the browser, so read them after the first render
  useEffect(() => {
    const on = localStorage.getItem(SOUND_KEY) !== 'off'
    soundRef.current = on
    setSoundOn(on)
    setNotifyPermission(notificationPermission())
    return unlockAudioOnFirstGesture()
  }, [])

  useEffect(() => flashTitleWhileHidden(alerts.length), [alerts.length])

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
        if (soundRef.current) playAlarm()
        showFallNotification(event)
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

  const toggleSound = useCallback(() => {
    const on = !soundRef.current
    soundRef.current = on
    setSoundOn(on)
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
    if (on) playAlarm() // a short preview, so the user knows what it sounds like
  }, [])
  const requestNotify = useCallback(() => {
    if (notificationPermission() !== 'default') return
    Notification.requestPermission().then(setNotifyPermission, () => {})
  }, [])

  const value = useMemo(
    () => ({
      alerts,
      live,
      dismiss,
      dismissAll,
      subscribe,
      soundOn,
      toggleSound,
      notifyPermission,
      requestNotify,
    }),
    [
      alerts,
      live,
      dismiss,
      dismissAll,
      subscribe,
      soundOn,
      toggleSound,
      notifyPermission,
      requestNotify,
    ]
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
