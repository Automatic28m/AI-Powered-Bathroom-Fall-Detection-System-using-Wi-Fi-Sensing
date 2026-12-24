'use client'

// The bathroom picture with its motion: it moves a little against the mouse, city lights
// twinkle, the lamp and candle flicker, steam rises, and Wi-Fi waves leave the Tx unit.
// The picture follows light/dark mode (--room-image / --suite-image, app/globals.css).
// Decoration only. Styles and keyframes: app/hub.css (.hub-stage).
import { useEffect, useRef } from 'react'

// Places in each picture, % from the left and top
const VIEWS = {
  room: { tx: [51.4, 74.6], rx: [80.5, 39.2], lamp: [28, 49], candle: [54.4, 61], tub: [59, 61] },
  suite: { tx: [32, 76.4], rx: [98.7, 34.3], lamp: [38.6, 47], candle: [53, 61.5], tub: [60, 62] },
}
// Lit windows: x, y, seconds of delay
const LIGHTS = {
  room: [
    [44.2, 47, 0],
    [47.3, 37.5, 2.1],
    [48.8, 49, 3.4],
    [51.6, 44, 1.2],
    [56, 50, 4.4],
    [61.4, 42, 0.7],
    [63.2, 47.5, 3],
    [68.6, 40, 1.8],
    [72.8, 47, 5.2],
    [77.4, 43, 2.6],
    [85.6, 42, 0.4],
    [88, 48, 3.8],
    [46, 56, 1.5],
    [60, 58, 2.9],
    [70, 57, 4.8],
    [86.5, 57, 0.9],
  ],
  suite: [
    [52.6, 44, 0],
    [55.8, 42, 2.1],
    [63.5, 36, 3.4],
    [66, 45, 1.2],
    [73, 38, 4.4],
    [76.4, 34, 0.7],
    [79, 43, 3],
    [84, 40, 1.8],
    [87.4, 33, 5.2],
    [91.6, 41, 2.6],
    [54, 53, 0.4],
    [70, 52, 3.8],
    [83, 54, 1.5],
    [92.6, 51, 2.9],
  ],
}

/** @param {number[]} p */
const at = ([left, top]) => ({ left: `${left}%`, top: `${top}%` })

/**
 * @param {{
 *   view?: 'room' | 'suite',
 *   alert?: boolean,
 *   beam?: 'ok' | 'warn' | 'bad' | null,
 *   sceneKey?: string | number,
 *   className?: string,
 * }} props
 *   alert: red light, only the room view has it; beam: colour of the Tx → Rx signal line,
 *   null hides it; sceneKey: a new value plays the "camera moves to this room" animation
 */
export default function RoomStage({
  view = 'room',
  alert = false,
  beam = null,
  sceneKey = '',
  className = '',
}) {
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null))
  const v = VIEWS[view]

  // Mouse position over the parent, -1 to 1, as CSS variables: no React render per move
  useEffect(() => {
    const el = ref.current
    const area = el?.parentElement
    if (!el || !area || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const onMove = (/** @type {PointerEvent} */ e) => {
      if (e.pointerType === 'touch') return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = area.getBoundingClientRect()
        el.style.setProperty('--px', (((e.clientX - box.left) / box.width) * 2 - 1).toFixed(3))
        el.style.setProperty('--py', (((e.clientY - box.top) / box.height) * 2 - 1).toFixed(3))
      })
    }
    const onLeave = () => {
      cancelAnimationFrame(frame)
      el.style.setProperty('--px', '0')
      el.style.setProperty('--py', '0')
    }
    area.addEventListener('pointermove', onMove)
    area.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      area.removeEventListener('pointermove', onMove)
      area.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  const [tx, rx] = [v.tx, v.rx]
  return (
    <div ref={ref} className={`hub-stage ${className}`} aria-hidden="true">
      <div className="hub-scene">
        <div key={sceneKey} className="hub-shot">
          <div className={`hub-pic hub-pic-${view}`} />
          {alert && view === 'room' && <div className="hub-pic hub-pic-alert" />}
          {LIGHTS[view].map(([x, y, delay]) => (
            <i
              key={`${x}-${y}`}
              className="hub-star"
              style={{ ...at([x, y]), animationDelay: `${delay}s` }}
            />
          ))}
          <i className="hub-glow" style={at(v.lamp)} />
          <i className="hub-glow hub-flame" style={at(v.candle)} />
          {[0, 1, 2].map((i) => (
            <i
              key={i}
              className="hub-steam"
              style={{ ...at([v.tub[0] + i * 3 - 2, v.tub[1]]), animationDelay: `${i * 2.4}s` }}
            />
          ))}
          {beam && (
            <svg
              className={`hub-beam hub-beam-${beam}`}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <path
                d={`M${tx.join(' ')}Q${(tx[0] + rx[0]) / 2} ${Math.min(tx[1], rx[1]) + 4} ${rx.join(' ')}`}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
          <span className={`hub-pin ${alert ? 'hub-pin-bad' : ''}`} style={at(tx)}>
            <i />
            <i />
            <i />
          </span>
        </div>
      </div>
    </div>
  )
}
