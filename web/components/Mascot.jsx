'use client'

// Mascot "น้องเวฟ" (temporary drawing; swap this file's SVG for the real mascot later).
// It floats, blinks, sends Wi-Fi waves from its antenna and wiggles when clicked.
// mood="worried" (a fall today) gives it raised brows, a frown and a sweat drop.
// followPointer: the eyes look toward the mouse (login page).
// Animations live in app/globals.css (.mascot-*) and stop for prefers-reduced-motion.
import { useEffect, useId, useRef, useState } from 'react'

const BODY = 'M120 56c54 0 86 40 86 94 0 52-36 78-86 78s-86-26-86-78c0-54 32-94 86-94z'
const INK = '#2b2540'

/**
 * @param {{
 *   mood?: 'happy' | 'worried',
 *   followPointer?: boolean,
 *   className?: string,
 *   label?: string,
 * }} props
 */
export default function Mascot({
  mood = 'happy',
  followPointer = false,
  className = 'w-40',
  label = 'น้องเวฟ มาสคอตของ FallSense',
}) {
  const id = useId().replace(/:/g, '')
  const svgRef = useRef(/** @type {SVGSVGElement | null} */ (null))
  const [look, setLook] = useState({ x: 0, y: 0 })
  const [wiggle, setWiggle] = useState(0)

  useEffect(() => {
    if (!followPointer) return undefined
    /** @param {PointerEvent} e */
    const onMove = (e) => {
      const box = svgRef.current?.getBoundingClientRect()
      if (!box) return
      const dx = e.clientX - (box.left + box.width / 2)
      const dy = e.clientY - (box.top + box.height * 0.58)
      const len = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, len / 300)
      setLook({ x: (dx / len) * 4.5 * reach, y: (dy / len) * 4 * reach })
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [followPointer])

  const worried = mood === 'worried'
  return (
    <svg
      ref={svgRef}
      viewBox="0 0 240 250"
      className={`mascot-hit cursor-pointer select-none overflow-visible ${wiggle ? 'mascot-wiggle' : ''} ${className}`}
      role="img"
      aria-label={label}
      onClick={() => setWiggle((n) => n + 1)}
      onAnimationEnd={(e) => e.animationName === 'mascot-wiggle' && setWiggle(0)}
    >
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fd9e3" />
          <stop offset=".45" stopColor="#8fb8ff" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={BODY} />
        </clipPath>
      </defs>

      <ellipse
        className="mascot-shadow"
        cx="120"
        cy="238"
        rx="66"
        ry="9"
        fill="#3c2f86"
        opacity=".14"
      />

      <g className="mascot-body">
        {/* Antenna + Wi-Fi waves */}
        <path d="M120 54v-18" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <circle cx="120" cy="30" r="9" fill="#7c5cf0" />
        <path
          className="mascot-arc"
          d="M103 18a20 20 0 0 1 34 0"
          fill="none"
          stroke="#7c5cf0"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          className="mascot-arc mascot-arc-2"
          d="M93 9a33 33 0 0 1 54 0"
          fill="none"
          stroke="#7c5cf0"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Body */}
        <path d={BODY} fill={`url(#${id}g)`} />
        <g clipPath={`url(#${id}c)`}>
          <ellipse cx="168" cy="214" rx="110" ry="58" fill="#3c2f86" opacity=".13" />
        </g>
        <ellipse
          cx="82"
          cy="100"
          rx="26"
          ry="13"
          fill="#fff"
          opacity=".55"
          transform="rotate(-28 82 100)"
        />

        {/* Eyes: blink (outer group) and look (inner group) */}
        <g className="mascot-pupils" style={{ transform: `translate(${look.x}px, ${look.y}px)` }}>
          <g className="mascot-eye">
            <ellipse cx="98" cy="146" rx="8" ry="11" fill={INK} />
            <circle cx="101" cy="142" r="2.8" fill="#fff" />
          </g>
          <g className="mascot-eye">
            <ellipse cx="142" cy="146" rx="8" ry="11" fill={INK} />
            <circle cx="145" cy="142" r="2.8" fill="#fff" />
          </g>
        </g>

        {/* Cheeks */}
        <ellipse cx="78" cy="168" rx="13" ry="7.5" fill="#f78fb7" opacity=".75" />
        <ellipse cx="162" cy="168" rx="13" ry="7.5" fill="#f78fb7" opacity=".75" />

        {worried ? (
          <>
            <path
              d="M110 172q10-9 20 0"
              fill="none"
              stroke={INK}
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M86 132l20-7M154 132l-20-7"
              stroke={INK}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path className="mascot-sweat" d="M190 96q8 14 0 20q-8-6 0-20z" fill="#8fb8ff" />
          </>
        ) : (
          <path
            d="M111 165q9 9 18 0"
            fill="none"
            stroke={INK}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        )}
      </g>
    </svg>
  )
}
