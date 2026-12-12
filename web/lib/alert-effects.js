'use client'

// Extra ways to get noticed when a fall arrives over SSE, on top of the red banner:
// an alarm sound, a desktop notification and a flashing tab title.
// Browser only. Every function does nothing on the server or when the browser
// doesn't support the feature.

/** localStorage key for the sound setting ("on" | "off"). On by default. */
export const SOUND_KEY = 'fallsense-alert-sound'

/** @type {AudioContext | null} */
let audioCtx = null

/**
 * Browsers only let a page play sound after the user has clicked or typed on it.
 * Call this once: it creates (or resumes) the audio context on the first gesture.
 * @returns {() => void} cleanup
 */
export function unlockAudioOnFirstGesture() {
  if (typeof window === 'undefined') return () => {}
  const unlock = () => {
    const Ctx = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext
    if (!Ctx) return
    audioCtx ??= new Ctx()
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
  }
  const opts = { capture: true, passive: true }
  window.addEventListener('pointerdown', unlock, opts)
  window.addEventListener('keydown', unlock, opts)
  return () => {
    window.removeEventListener('pointerdown', unlock, opts)
    window.removeEventListener('keydown', unlock, opts)
  }
}

/**
 * Three two-tone beeps (about 1.5 s), made with the Web Audio API so no sound file
 * is needed. Silent if the user hasn't clicked the page yet.
 */
export function playAlarm() {
  if (!audioCtx || audioCtx.state !== 'running') return
  const start = audioCtx.currentTime + 0.05
  for (let i = 0; i < 3; i += 1) {
    beep(start + i * 0.5, 880)
    beep(start + i * 0.5 + 0.2, 660)
  }
}

/** @param {number} at  start time (s) @param {number} freq  Hz */
function beep(at, freq) {
  if (!audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = 'square'
  osc.frequency.value = freq
  // Short fade in and out so the beep doesn't click
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(0.12, at + 0.01)
  gain.gain.setValueAtTime(0.12, at + 0.16)
  gain.gain.linearRampToValueAtTime(0, at + 0.18)
  osc.connect(gain).connect(audioCtx.destination)
  osc.start(at)
  osc.stop(at + 0.2)
}

/** @returns {'unsupported' | NotificationPermission} */
export function notificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

/**
 * Desktop notification for a fall, shown only when the user isn't looking at this
 * tab (the banner covers that case). Needs permission and HTTPS (or localhost).
 * @param {import('@/lib/fall-events').FallEventItem} event
 */
export function showFallNotification(event) {
  if (notificationPermission() !== 'granted') return
  if (document.visibilityState === 'visible' && document.hasFocus()) return
  try {
    const n = new Notification(`พบการล้ม — ${event.bathroom.name}`, {
      body: `${event.bathroom.house.name} · ความเชื่อมั่น ${Math.round(event.confidence * 100)}%`,
      tag: `fall-${event.id}`,
      icon: '/icon.svg',
      requireInteraction: true,
    })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    // Some mobile browsers only allow notifications from a service worker
  }
}

/**
 * While `count` > 0 and the tab is hidden, swap the tab title every second with a
 * warning. Stops and puts the real title back when the tab is shown again.
 * @param {number} count
 * @returns {() => void} cleanup
 */
export function flashTitleWhileHidden(count) {
  if (typeof document === 'undefined' || count === 0) return () => {}
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let timer
  let original = ''
  const stop = () => {
    clearInterval(timer)
    timer = undefined
    if (original) document.title = original
    original = ''
  }
  const update = () => {
    if (document.visibilityState === 'visible') return stop()
    if (timer) return undefined
    original = document.title
    let warn = true
    timer = setInterval(() => {
      document.title = warn ? `⚠ พบการล้ม (${count}) — FallSense` : original
      warn = !warn
    }, 1000)
    return undefined
  }
  update()
  document.addEventListener('visibilitychange', update)
  return () => {
    document.removeEventListener('visibilitychange', update)
    stop()
  }
}
