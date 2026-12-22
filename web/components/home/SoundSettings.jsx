'use client'

// Alarm sound on this device: on/off, which sound, how loud, and whether it keeps
// ringing until someone answers. Saved in the browser (lib/alert-effects.js), so a
// phone and a computer can differ.
import { Play, Volume2 } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import Switch from '@/components/Switch'
import { ALARM_TONES } from '@/lib/alert-effects'

export default function SoundSettings() {
  const { soundOn, toggleSound, soundPrefs, changeSoundPrefs, testSound } = useFallAlerts()

  return (
    <section className="sedap-card">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-brand text-base font-bold text-ink">
            <Volume2 className="size-[18px] text-ink-subtle" />
            เสียงเตือนบนอุปกรณ์นี้
          </h2>
          <p className="mt-0.5 text-sm text-ink-subtle">ดังเมื่อพบการล้มขณะเปิดหน้าเว็บนี้ค้างไว้</p>
        </div>
        <Switch on={soundOn} label="เสียงเตือนเมื่อพบการล้ม" onClick={toggleSound} />
      </div>

      <fieldset disabled={!soundOn} className="mt-5 space-y-5 disabled:opacity-50">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="เสียง">
          {ALARM_TONES.map((t) => {
            const on = soundPrefs.tone === t.value
            return (
              <label
                key={t.value}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors ${
                  on ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong'
                }`}
              >
                <input
                  type="radio"
                  name="alarm-tone"
                  checked={on}
                  onChange={() => {
                    changeSoundPrefs({ tone: t.value })
                    testSound()
                  }}
                  className="size-5 shrink-0 accent-accent"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{t.label}</span>
                  <span className="block text-xs text-ink-subtle">{t.hint}</span>
                </span>
              </label>
            )
          })}
        </div>

        <div>
          <label
            htmlFor="alarm-volume"
            className="mb-1 flex justify-between text-sm font-semibold text-ink"
          >
            ความดัง
            <span className="tabular-nums">{soundPrefs.volume}%</span>
          </label>
          <input
            id="alarm-volume"
            type="range"
            min={10}
            max={100}
            step={10}
            value={soundPrefs.volume}
            onChange={(e) => changeSoundPrefs({ volume: Number(e.target.value) })}
            className="h-11 w-full cursor-pointer accent-accent"
          />
        </div>

        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">ดังซ้ำจนกว่าจะกดรับทราบ</p>
            <p className="text-xs text-ink-subtle">ถ้าปิดไว้ เสียงจะดังครั้งเดียวต่อการล้มหนึ่งครั้ง</p>
          </div>
          <Switch
            on={soundPrefs.repeat}
            label="ดังซ้ำจนกว่าจะกดรับทราบ"
            onClick={() => changeSoundPrefs({ repeat: !soundPrefs.repeat })}
          />
        </div>

        <button
          type="button"
          onClick={testSound}
          className="sedap-btn-outline h-12 w-full sm:w-auto"
        >
          <Play className="size-4" />
          ทดสอบเสียง
        </button>
      </fieldset>

      <p className="mt-5 rounded-2xl bg-subtle/70 px-4 py-3 text-xs leading-relaxed text-ink-subtle">
        ต้องแตะหน้าเว็บอย่างน้อยหนึ่งครั้งก่อน เสียงจึงจะดังได้ และบนโทรศัพท์เสียงอาจไม่ดังเมื่อล็อกหน้าจอหรือสลับไปแอปอื่น
      </p>
    </section>
  )
}
