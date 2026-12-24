'use client'

// Top of both dashboards: the bathroom picture with the greeting, today's state, the
// chosen bathroom with its facts, and buttons to step through the rooms
import { ChevronLeft, ChevronRight } from 'lucide-react'
import RoomStage from '@/components/hub/RoomStage'
import { greetingOf, useNow } from '@/lib/use-now'

/**
 * @param {{
 *   name: string,
 *   note?: string,
 *   status: string,
 *   statusNote?: string,
 *   tone?: 'ok' | 'bad' | 'wait',
 *   alert?: boolean,
 *   beam?: 'ok' | 'warn' | 'bad' | null,
 *   room?: { id: number, name: string } | null,
 *   chips?: React.ReactNode,
 *   onStep?: (step: 1 | -1) => void,
 * }} props
 *   tone: bad = a fall today; alert: the chosen room just had a fall (red light);
 *   onStep: missing = only one room, no buttons
 */
export default function HubHero({
  name,
  note,
  status,
  statusNote,
  tone = 'ok',
  alert = false,
  beam = null,
  room = null,
  chips,
  onStep,
}) {
  const now = useNow()
  return (
    <section className="hub-hero" aria-label="ภาพรวม">
      <RoomStage alert={alert} beam={beam} sceneKey={room?.id ?? ''} className="hub-stage-fade" />

      <div className="hub-hi">
        <div className="hub-hi-name">
          <span>{greetingOf(now)}</span>
          <h1>{name}</h1>
          <p>{note || '\u00a0'}</p>
        </div>
        <div className="hub-sec" data-tone={tone} role="status">
          <b key={status}>{status}</b>
          {statusNote && <span>{statusNote}</span>}
        </div>
      </div>

      {room && (
        <div className="hub-room">
          <div key={room.id} className="hub-room-in min-w-0">
            <h2>{room.name}</h2>
            <div className="flex flex-wrap gap-2">{chips}</div>
          </div>
          {onStep && (
            <div className="hub-steps">
              <button
                type="button"
                className="icon-btn"
                onClick={() => onStep(-1)}
                aria-label="ห้องก่อนหน้า"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onStep(1)}
                aria-label="ห้องถัดไป"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const CHIP_ICON = { ok: 'text-primary-strong', warn: 'text-warning-strong', bad: '', off: '' }

/**
 * One fact about the chosen room, on the picture
 * @param {{
 *   icon: React.ComponentType<{ className?: string }>,
 *   tone?: keyof typeof CHIP_ICON,
 *   children: React.ReactNode,
 * }} props  tone: bad = the whole chip is red
 */
export function HeroChip({ icon: Icon, tone = 'off', children }) {
  return (
    <span className={`hub-chip ${tone === 'bad' ? 'hub-chip-bad' : ''}`}>
      <Icon className={`size-[17px] shrink-0 ${CHIP_ICON[tone]}`} />
      {children}
    </span>
  )
}
