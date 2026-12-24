'use client'

// Alarm sound on this device: on/off, which sound, how loud, and whether it keeps
// ringing until someone answers. Saved in the browser (lib/alert-effects.js), so a
// phone and a computer can differ.
import { Volume2 } from 'lucide-react'
import { useFallAlerts } from '@/components/falls/FallAlertsProvider'
import Card from '@/components/hub/Card'
import Switch from '@/components/Switch'
import { ALARM_TONES } from '@/lib/alert-effects'

export default function SoundSettings() {
  const { soundOn, toggleSound, soundPrefs, changeSoundPrefs, testSound } = useFallAlerts()

  return (
    <Card
      title="เสียงเตือนบนอุปกรณ์นี้"
      sub="ดังเมื่อพบการล้มขณะเปิดหน้าเว็บนี้ค้างไว้"
      tools={<Switch on={soundOn} label="เสียงเตือนเมื่อพบการล้ม" onClick={toggleSound} />}
    >
      <fieldset
        disabled={!soundOn}
        className="space-y-4 transition-opacity duration-300 disabled:opacity-45"
      >
        <div className="hub-choices grid-cols-3" role="group" aria-label="เสียง">
          {ALARM_TONES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={soundPrefs.tone === t.value}
              title={t.hint}
              onClick={() => {
                changeSoundPrefs({ tone: t.value })
                testSound()
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="block font-medium text-ink">
          <span className="tabular-nums">ความดัง {soundPrefs.volume}%</span>
          <input
            type="range"
            min={10}
            max={100}
            step={10}
            value={soundPrefs.volume}
            onChange={(e) => changeSoundPrefs({ volume: Number(e.target.value) })}
            className="h-11 w-full cursor-pointer accent-accent"
          />
        </label>

        <div className="hub-row">
          <div className="min-w-0 flex-1">
            <b>ดังซ้ำจนกว่าจะกดรับทราบ</b>
            <span>ถ้าปิดไว้ เสียงจะดังครั้งเดียวต่อการล้มหนึ่งครั้ง</span>
          </div>
          <Switch
            on={soundPrefs.repeat}
            label="ดังซ้ำจนกว่าจะกดรับทราบ"
            onClick={() => changeSoundPrefs({ repeat: !soundPrefs.repeat })}
          />
        </div>

        <button type="button" onClick={testSound} className="sedap-btn-outline">
          <Volume2 className="size-[18px]" />
          ทดสอบเสียง
        </button>
      </fieldset>

      <p className="mt-4 text-sm text-ink-subtle">
        ต้องแตะหน้าเว็บอย่างน้อยหนึ่งครั้งก่อน เสียงจึงจะดังได้ และบนโทรศัพท์เสียงอาจไม่ดังเมื่อล็อกหน้าจอหรือสลับไปแอปอื่น
      </p>
    </Card>
  )
}
