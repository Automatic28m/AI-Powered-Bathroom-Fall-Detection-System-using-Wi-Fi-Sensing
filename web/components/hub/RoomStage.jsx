'use client'

// The bathroom picture with its motion: it moves a little against the mouse, city lights
// twinkle, the lamp and candle flicker, steam rises, and Wi-Fi waves leave the Tx unit on
// the left wall and cross the room to the Rx unit on the right wall, as in the 3D view.
// The picture follows light/dark mode (--room-image / --suite-image, app/globals.css).
// Decoration only. Styles and keyframes: app/hub.css (.hub-stage).
import { useEffect, useRef } from 'react'

// Places in each picture, % from the left and top. The Tx and Rx units hang on the side
// walls, 1.45 m up; in the suite view the Rx wall is out of the picture, on the right.
const VIEWS = {
  room: {
    tx: [14.9, 46.8],
    rx: [87.7, 46.8],
    lamp: [32.1, 49.2],
    candle: [53.5, 59],
    tub: [57.2, 58.7],
  },
  suite: {
    tx: [24.6, 44.4],
    rx: [126.2, 44.4],
    lamp: [38.6, 47],
    candle: [53, 61.5],
    tub: [60, 62],
  },
}
// Lit windows: x, y, seconds of delay
const LIGHTS = {
  room: [
    [44.9, 47.4, 0],
    [47.6, 39.1, 2.1],
    [48.9, 49.2, 3.4],
    [51.4, 44.8, 1.2],
    [55.3, 50.1, 4.4],
    [60, 43, 0.7],
    [61.6, 47.9, 3],
    [66.4, 41.3, 1.8],
    [70.1, 47.4, 5.2],
    [74.1, 43.9, 2.6],
    [81.3, 43, 0.4],
    [83.4, 48.3, 3.8],
    [46.5, 55.4, 1.5],
    [58.8, 57.1, 2.9],
    [67.6, 56.2, 4.8],
    [82.1, 56.2, 0.9],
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
 *   alert: red light, only the room view has it; beam: colour of the Tx → Rx signal (line,
 *   moving dots and the sensing zone around the line), null hides it; sceneKey: a new value plays the "camera moves to this room" animation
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
            <div className={`hub-link hub-beam-${beam}`}>
              <i
                className="hub-zone"
                style={{
                  left: `${tx[0]}%`,
                  top: `${(tx[1] + rx[1]) / 2}%`,
                  width: `${rx[0] - tx[0]}%`,
                }}
              />
              <svg className="hub-beam" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path d={`M${tx.join(' ')}L${rx.join(' ')}`} vectorEffect="non-scaling-stroke" />
              </svg>
              {[0, 1, 2, 3].map((i) => (
                <i
                  key={i}
                  className="hub-dot"
                  style={
                    /** @type {React.CSSProperties} */ ({
                      '--x0': `${tx[0]}%`,
                      '--y0': `${tx[1]}%`,
                      '--x1': `${rx[0]}%`,
                      '--y1': `${rx[1]}%`,
                      animationDelay: `${i * -0.6}s`,
                    })
                  }
                />
              ))}
              <span className="hub-pin hub-pin-rx" style={at(rx)}>
                <i />
              </span>
            </div>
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
