'use client'

// Extra ways to get noticed when a fall arrives over SSE, on top of the red banner:
// an alarm sound, a desktop notification and a flashing tab title.
// Browser only. Every function does nothing on the server or when the browser
// doesn't support the feature.

/** localStorage key for the sound setting ("on" | "off"). On by default. */
export const SOUND_KEY = 'fallsense-alert-sound'
/** localStorage key for the other sound settings, as JSON (SoundPrefs). */
const SOUND_PREFS_KEY = 'fallsense-alert-sound-prefs'

/**
 * @typedef {'beep' | 'siren' | 'chime'} AlarmTone
 * @typedef {{ tone: AlarmTone, volume: number, repeat: boolean }} SoundPrefs
 *   volume 10–100; repeat: ring again until someone answers the alert
 */

/** @type {{ value: AlarmTone, label: string, hint: string }[]} */
export const ALARM_TONES = [
  { value: 'beep', label: 'บี๊บ', hint: 'สั้น ชัดเจน' },
  { value: 'siren', label: 'ไซเรน', hint: 'ดังเด่น ได้ยินจากอีกห้อง' },
  { value: 'chime', label: 'กริ่งนุ่ม', hint: 'ไม่ตกใจ เหมาะกับกลางคืน' },
]

/** @type {SoundPrefs} */
export const DEFAULT_SOUND_PREFS = { tone: 'beep', volume: 60, repeat: false }

/** The saved sound settings; anything missing or broken falls back to the default. */
export function loadSoundPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_PREFS_KEY) ?? '{}') ?? {}
    return {
      tone: ALARM_TONES.some((t) => t.value === saved.tone) ? saved.tone : DEFAULT_SOUND_PREFS.tone,
      volume:
        typeof saved.volume === 'number'
          ? Math.min(100, Math.max(10, saved.volume))
          : DEFAULT_SOUND_PREFS.volume,
      repeat: saved.repeat === true,
    }
  } catch {
    return DEFAULT_SOUND_PREFS
  }
}

/** @param {SoundPrefs} prefs */
export function saveSoundPrefs(prefs) {
  try {
    localStorage.setItem(SOUND_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Storage blocked: the settings still work until the page closes
  }
}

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
 * One alarm (about 1.5–2 s), made with the Web Audio API so no sound file is needed.
 * Silent if the user hasn't clicked the page yet.
 * @param {SoundPrefs} [prefs]
 */
export function playAlarm({ tone, volume } = DEFAULT_SOUND_PREFS) {
  if (!audioCtx || audioCtx.state !== 'running') return
  const start = audioCtx.currentTime + 0.05
  const level = volume / 100
  if (tone === 'siren') {
    for (let i = 0; i < 2; i += 1) {
      note({
        at: start + i * 0.9,
        length: 0.85,
        type: 'sawtooth',
        from: 550,
        to: 1250,
        peak: 0.25 * level,
      })
    }
  } else if (tone === 'chime') {
    for (const [i, freq] of [784, 659, 523].entries()) {
      note({
        at: start + i * 0.45,
        length: 0.9,
        type: 'sine',
        from: freq,
        peak: 0.5 * level,
        fade: true,
      })
    }
  } else {
    for (let i = 0; i < 3; i += 1) {
      note({ at: start + i * 0.5, length: 0.18, type: 'square', from: 880, peak: 0.2 * level })
      note({
        at: start + i * 0.5 + 0.2,
        length: 0.18,
        type: 'square',
        from: 660,
        peak: 0.2 * level,
      })
    }
  }
}

/**
 * @param {{
 *   at: number, length: number, type: OscillatorType,
 *   from: number, to?: number, peak: number, fade?: boolean,
 * }} n  at/length in seconds; from → to: a pitch sweep (Hz) up and back;
 *       fade: die away like a bell instead of holding the level
 */
function note({ at, length, type, from, to, peak, fade = false }) {
  if (!audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  const end = at + length
  osc.type = type
  osc.frequency.setValueAtTime(from, at)
  if (to) {
    osc.frequency.linearRampToValueAtTime(to, at + length / 2)
    osc.frequency.linearRampToValueAtTime(from, end)
  }
  // Short fade in and out so the sound doesn't click
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(peak, at + 0.01)
  if (!fade) gain.gain.setValueAtTime(peak, end - 0.02)
  gain.gain.linearRampToValueAtTime(0, end)
  osc.connect(gain).connect(audioCtx.destination)
  osc.start(at)
  osc.stop(end + 0.02)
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
