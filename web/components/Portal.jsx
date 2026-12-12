'use client'

// Renders children straight into <body>. Glass cards use backdrop-filter, and an
// element with backdrop-filter (or a transform) becomes the box that position:fixed
// children are placed in, so a modal drawn inside a card would be stuck in that card.
import { createPortal } from 'react-dom'

/** @param {{ children: React.ReactNode }} props */
export default function Portal({ children }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.body)
}
