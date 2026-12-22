// Fall events: list shape, who may see what, heatmap files (WA-16, WU-2, Design.md §5–§7)
//
// ai-service writes fall_events and the heatmap PNG; the web only reads them. The web
// writes fall_reviews: the family's answer, real fall or false alarm.
// heatmap_path is stored RELATIVE to DATA_DIR with forward slashes, like baselines
// (e.g. "heatmaps/2026-12/42.png"). An absolute "/data/..." path is accepted too.

import path from 'node:path'
import { dataDir } from '@/lib/baselines'

/** Fields every fall event list returns. heatmap_path stays on the server. */
export const FALL_EVENT_SELECT = {
  id: true,
  detectedAt: true,
  confidence: true,
  modelVersion: true,
  result: true,
  bathroom: {
    select: { id: true, name: true, house: { select: { id: true, name: true } } },
  },
  review: {
    select: {
      verdict: true,
      note: true,
      updatedAt: true,
      reviewedBy: { select: { fullName: true } },
    },
  },
}

/**
 * Falls that count in the numbers and the matrix: every detected fall, minus the ones
 * the family marked as a false alarm.
 * @type {import('@prisma/client').Prisma.FallEventWhereInput}
 */
export const COUNTED_FALLS = { OR: [{ review: { is: null } }, { review: { verdict: 'real' } }] }

/**
 * @typedef {object} FallEventItem
 * @property {number} id
 * @property {Date | string} detectedAt
 * @property {number} confidence  0–1
 * @property {string} modelVersion
 * @property {Record<string, any>} result  e.g. { label, confidence, model, inference_ms }
 * @property {{ id: number, name: string, house: { id: number, name: string } }} bathroom
 * @property {FallReviewItem | null} [review]  null until someone in the house answers
 */

/**
 * @typedef {object} FallReviewItem
 * @property {'real' | 'false_alarm'} verdict
 * @property {string | null} note
 * @property {Date | string} updatedAt
 * @property {{ fullName: string } | null} reviewedBy
 */

/**
 * Prisma `where` that limits fall events to what this account may see:
 * an admin sees every house, a user only their own house (Design.md §6.2).
 * A user with no house sees nothing.
 * @param {import('@/lib/session').CurrentUser} user
 * @returns {import('@prisma/client').Prisma.FallEventWhereInput}
 */
export function fallScopeOf(user) {
  if (user.role === 'admin') return {}
  return { bathroom: { houseId: user.houseId ?? -1 } }
}

/**
 * Same rule as fallScopeOf, for one event that is already loaded.
 * @param {import('@/lib/session').CurrentUser} user
 * @param {FallEventItem} event
 */
export function canSeeFall(user, event) {
  return (
    user.role === 'admin' || (user.houseId !== null && event.bathroom.house.id === user.houseId)
  )
}

/**
 * Absolute path of a heatmap file, or null when heatmap_path points outside
 * DATA_DIR (e.g. "../../etc/passwd"), so a bad row can never serve other files.
 * @param {string} heatmapPath
 */
export function heatmapFile(heatmapPath) {
  const root = dataDir()
  const rel = heatmapPath.replace(/\\/g, '/').replace(/^\/data\//, '')
  const abs = path.resolve(root, rel)
  return abs.startsWith(root + path.sep) ? abs : null
}
