'use client'

// The 3D bathroom with its buttons and floating labels. three.js is large, so
// bathroom-3d.js is only downloaded when a room is opened.
import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { getDevice, statusOf } from '@/lib/mock-devices'
import { Dot, STATE_STYLES } from './DeviceStatus'

// The stage is dark in both themes, so its lights are brighter than the page's
/** @type {Record<import('@/lib/mock-devices').DeviceState, string>} */
const LIGHT = {
  ok: 'text-[#6ff0ad]',
  warn: 'text-[#ffd27a]',
  bad: 'text-[#ff8a7a]',
  unknown: 'text-[#b6b5cc]',
}
const LABEL =
  'pointer-events-none absolute left-0 top-0 flex items-center gap-[7px] whitespace-nowrap rounded-xl border border-white/15 bg-[#0e101c]/70 px-[11px] py-1.5 font-semibold backdrop-blur-sm'
const TOOL =
  'inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-[13px] font-semibold text-[#ecebfa] backdrop-blur'

/** Draws again with its parent, which ticks 4 times a second @param {{ bathroomId: number }} props */
export default function BathroomScene({ bathroomId }) {
  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const txRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const rxRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const linkRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const sceneRef = useRef(
    /** @type {ReturnType<typeof import('./bathroom-3d').createBathroom3D> | null} */ (null)
  )
  const idRef = useRef(bathroomId)
  const [phase, setPhase] = useState(/** @type {'loading' | 'ready' | 'failed'} */ ('loading'))
  const [zone, setZone] = useState(true)
  const [spin, setSpin] = useState(true)

  useEffect(() => {
    idRef.current = bathroomId
  }, [bathroomId])

  useEffect(() => {
    let cancelled = false
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) setSpin(false)
    import('./bathroom-3d')
      .then(({ createBathroom3D }) => {
        if (cancelled || !stageRef.current) return
        sceneRef.current = createBathroom3D({
          stage: stageRef.current,
          labels: { tx: txRef.current, rx: rxRef.current, link: linkRef.current },
          getDevice: () => getDevice(idRef.current),
          still,
          onGrab: () => setSpin(false),
        })
        setPhase('ready')
      })
      .catch((err) => {
        console.error('3D bathroom failed', err)
        if (!cancelled) setPhase('failed')
      })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => sceneRef.current?.setZone(zone), [zone, phase])
  useEffect(() => sceneRef.current?.setSpin(spin), [spin, phase])

  const device = getDevice(bathroomId)
  const status = statusOf(device)
  const shown = phase === 'ready' ? '' : 'invisible'

  return (
    <div
      ref={stageRef}
      className="relative min-h-[340px] touch-none overflow-hidden rounded-[20px] bg-[radial-gradient(120%_90%_at_50%_35%,#2b2f48_0%,#161928_55%,#0e1019_100%)] sm:min-h-[420px] lg:sticky lg:top-0 lg:h-[calc(100dvh-14.5rem)] lg:max-h-[760px] lg:min-h-[480px] lg:self-start"
    >
      {phase !== 'ready' && (
        <p className="absolute inset-0 grid place-items-center text-[15px] text-[#c9c8e0]">
          {phase === 'loading' ? 'กำลังโหลดภาพ 3D…' : 'แสดงภาพ 3D ไม่ได้ในเบราว์เซอร์นี้'}
        </p>
      )}

      {/* z-10: above the canvas, which bathroom-3d.js adds as the last child */}
      <div className={`pointer-events-none absolute inset-0 z-10 ${shown}`}>
        {
          /** @type {const} */ ([
            ['Tx', status.tx, txRef],
            ['Rx', status.rx, rxRef],
          ]).map(([name, state, ref]) => (
            <div key={name} ref={ref} className={`${LABEL} text-[13px] ${LIGHT[state]}`}>
              <Dot />
              {name} <span className="font-medium text-[#a9a8c4]">{STATE_STYLES[state].label}</span>
            </div>
          ))
        }
        <div
          ref={linkRef}
          className={`${LABEL} text-sm tabular-nums max-sm:hidden ${LIGHT[status.link]}`}
        >
          {status.flowing ? (
            <>
              {device.hz.toFixed(1)} Hz{' '}
              <span className="font-medium text-[#a9a8c4]">· loss {device.loss.toFixed(1)}%</span>
            </>
          ) : (
            'ไม่มีสัญญาณ'
          )}
        </div>

        <p className="absolute left-4 top-[60px] flex items-center gap-2 text-[13px] text-[#c9c8e0] sm:top-3.5">
          <RotateCcw className="size-4" /> ลากเพื่อหมุน · เลื่อน/บีบเพื่อซูม
        </p>
        <div className="pointer-events-auto absolute right-3 top-3 flex gap-2">
          <button
            type="button"
            aria-pressed={zone}
            onClick={() => setZone(!zone)}
            className={`${TOOL} ${zone ? 'bg-white/20' : 'bg-white/10'}`}
          >
            โซนตรวจจับ
          </button>
          <button
            type="button"
            aria-pressed={spin}
            onClick={() => setSpin(!spin)}
            className={`${TOOL} ${spin ? 'bg-white/20' : 'bg-white/10'}`}
          >
            หมุนอัตโนมัติ
          </button>
          <button
            type="button"
            onClick={() => sceneRef.current?.resetView()}
            className={`${TOOL} bg-white/10`}
            aria-label="รีเซ็ตมุมมอง"
            title="รีเซ็ตมุมมอง"
          >
            <RotateCcw className="size-[18px]" />
          </button>
        </div>

        <div className="absolute bottom-3.5 left-3.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {
            /** @type {const} */ ([
              ['ok', 'text-[#3ee08f]'],
              ['warn', 'text-[#ffc24a]'],
              ['bad', 'text-[#ff5a4a]'],
            ]).map(([state, color]) => (
              <span
                key={state}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0e101c]/60 px-2.5 py-1 text-[#dcdbee]"
              >
                <Dot className={color} />
                {STATE_STYLES[state].label}
              </span>
            ))
          }
        </div>
      </div>
    </div>
  )
}
