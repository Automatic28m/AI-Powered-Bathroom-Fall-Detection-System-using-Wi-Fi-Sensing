'use client'

// FallSense logo: gradient squircle with Wi-Fi arcs and the mascot's eyes.
// Same drawing as app/icon.svg (the browser tab icon).
import { useId } from 'react'

/** @param {{ className?: string }} props */
export function LogoMark({ className = 'size-10' }) {
  const id = useId()
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5fd9e3" />
          <stop offset=".45" stopColor="#8fb8ff" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#${id})`} />
      <path
        d="M20 22a17 17 0 0 1 24 0"
        fill="none"
        stroke="#fff"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M26 28a8.5 8.5 0 0 1 12 0"
        fill="none"
        stroke="#fff"
        strokeWidth="4.5"
        strokeLinecap="round"
        opacity=".8"
      />
      <ellipse cx="25" cy="42" rx="3.6" ry="5" fill="#2b2540" />
      <ellipse cx="39" cy="42" rx="3.6" ry="5" fill="#2b2540" />
    </svg>
  )
}

/** "FallSense." word mark @param {{ className?: string }} props */
export function LogoText({ className = 'text-xl' }) {
  return (
    <span className={`font-brand font-bold tracking-tight text-ink ${className}`}>
      FallSense<span className="text-accent">.</span>
    </span>
  )
}
