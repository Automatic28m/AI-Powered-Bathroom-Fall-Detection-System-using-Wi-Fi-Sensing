'use client'

// /home/first-aid: what to do when someone has fallen in the bathroom. Written for a
// person in a hurry: one question picks the steps. Every step comes from a published
// source in SOURCES (Thai Department of Disease Control, Ramathibodi Hospital, NHS) and
// says which one with a numbered mark. Add nothing that no source says; when a source
// changes, update the step, its mark and the access date together.
import { useState } from 'react'
import { Phone } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import Card from '@/components/hub/Card'

// Checked on 22 Dec 2026 (2569)
const ACCESSED = '22 ธ.ค. 2569'

const SOURCES = [
  {
    id: 1,
    org: 'กองป้องกันการบาดเจ็บ กรมควบคุมโรค',
    title: 'Fall Facts การพลัดตกหกล้มในผู้สูงอายุ',
    date: '10 มี.ค. 2565',
    url: 'https://ddc.moph.go.th/dip/news.php?news=23887&deptcode=dip',
  },
  {
    id: 2,
    org: 'สำนักสื่อสารความเสี่ยงและพัฒนาพฤติกรรมสุขภาพ กรมควบคุมโรค',
    title: 'กรมควบคุมโรค ห่วงใยผู้สูงอายุ ชวนลูกหลานปรับปรุงห้องน้ำให้ปลอดภัย ห่างไกลอุบัติเหตุหกล้ม',
    date: '24 ธ.ค. 2567',
    url: 'https://ddc.moph.go.th/brc/news.php?news=48666&deptcode=brc',
  },
  {
    id: 3,
    org: 'สำนักงานป้องกันควบคุมโรคที่ 7 ขอนแก่น กรมควบคุมโรค',
    title: 'กรมควบคุมโรค ห่วงผู้สูงอายุพลัดตกหกล้มในช่วงฤดูฝน',
    date: '14 มิ.ย. 2565',
    url: 'https://ddc.moph.go.th/odpc7/news.php?news=26077&deptcode=odpc7',
  },
  {
    id: 4,
    org: 'โรงพยาบาลรามาธิบดี มหาวิทยาลัยมหิดล',
    title: 'คำแนะนำสำหรับผู้ที่มีสมองบาดเจ็บ: วิธีดูแลและสังเกตอาการที่บ้าน',
    date: null,
    url: 'https://www.rama.mahidol.ac.th/rama_hospital/th/services/er/knowledge/01212015-1456-th',
  },
  {
    id: 5,
    org: 'NHS (สหราชอาณาจักร) แปลและเรียบเรียงเป็นภาษาไทย',
    title: 'Falls',
    date: 'ทบทวนล่าสุด 6 มี.ค. 2568',
    url: 'https://www.nhs.uk/conditions/falls/',
  },
]

// Each step is [text, source ids]
const CASES = [
  {
    id: 'hurt',
    label: 'ขยับไม่ได้ ลุกเองไม่ได้ หรือเจ็บมาก',
    title: 'ห้ามอุ้มหรือเคลื่อนย้าย แล้วโทร 1669',
    steps: [
      ['ถ้าขยับไม่ได้ ให้ญาติหรือผู้ดูแลโทร 1669', [3]],
      [
        'ถ้าพบอวัยวะผิดรูป ห้ามเข้าไปอุ้มหรือเคลื่อนย้าย ให้รีบโทร 1669 เพื่อขอความช่วยเหลือจากระบบบริการการแพทย์ฉุกเฉินทันที',
        [2],
      ],
      ['ถ้าอาจบาดเจ็บที่ศีรษะ หลัง คอ หรือสะโพก ให้ขอความช่วยเหลือฉุกเฉินเช่นกัน', [5]],
      ['ระหว่างรอ ให้ผู้ล้มอยู่ในท่าที่สบายและห่มผ้าให้อบอุ่น', [5]],
    ],
  },
  {
    id: 'ok',
    label: 'รู้สึกตัวดี ไม่เจ็บ ลุกเองได้',
    title: 'ค่อย ๆ ให้ลุกเอง คอยประคอง แต่อย่ายกตัวแทน',
    steps: [
      ['ไม่ต้องรีบ อย่าลุกเร็วเกินไป', [5]],
      ['พลิกตัวตะแคง แล้วใช้แขนดันตัวขึ้นอยู่ในท่าคลานเข่า', [5]],
      ['หาของที่มั่นคงไว้จับ เช่น เฟอร์นิเจอร์หนัก ๆ ขอบอ่างอาบน้ำ หรืออ่างล้างหน้า', [5]],
      ['วางเท้าข้างหนึ่งราบกับพื้น แล้วค่อย ๆ ยืนขึ้นโดยจับของที่มั่นคงไว้', [5]],
      ['นั่งพักจนกว่าจะหายดี', [5]],
      ['ช่วยประคองได้ แต่อย่าพยายามยกตัวผู้ล้มขึ้นเอง', [5]],
    ],
  },
]

const FIRST_STEPS = [
  ['ตั้งสติ แล้วประเมินความปลอดภัยรอบตัวก่อนเข้าไปช่วย', [2]],
  ['ห้ามรีบพยุงให้ลุกทันที ให้ประเมินอาการก่อน เช่น ปวดหรือเวียนศีรษะหรือไม่', [1]],
]

const AFTER = [
  [
    'แจ้งผู้ดูแลและบุคลากรสาธารณสุข แล้วพบแพทย์ทันที เพื่อตรวจหาการบาดเจ็บที่มองไม่เห็น เช่น เลือดออกในสมอง กระดูกหัก หรือบาดเจ็บข้อต่อ',
    [1],
  ],
  ['หาสาเหตุของการล้มร่วมกับแพทย์ เพื่อป้องกันการล้มซ้ำ', [1]],
  ['อย่าหยุดเดินเพราะกลัวล้มซ้ำ และทำกายภาพบำบัดตามที่แพทย์แนะนำ', [1]],
]

const HEAD_SIGNS = [
  'ซึมลงกว่าเดิม ปลุกไม่ตื่น หรือหมดสติ',
  'กระสับกระส่าย พูดหรือมีพฤติกรรมผิดปกติ',
  'ชักกระตุก',
  'แขนขาอ่อนแรงลง',
  'มีไข้ หรืออาเจียน',
  'ปวดศีรษะ กินยาแก้ปวดแล้วไม่ทุเลา หรือปวดท้ายทอย',
  'มีน้ำใสหรือน้ำใสปนเลือดออกจากหู จมูก หรือไหลลงคอ',
  'เวียนศีรษะ ตาพร่า หรือเห็นภาพซ้อน',
]

const DONTS = [
  ['รีบพยุงหรือดึงให้ลุกขึ้นทันที', [1]],
  ['อุ้มหรือเคลื่อนย้าย ถ้าพบอวัยวะผิดรูป', [2]],
  ['ยกตัวผู้ล้มขึ้นเอง', [5]],
]

export default function FirstAidGuide() {
  const [open, setOpen] = useState('hurt')
  const current = CASES.find((c) => c.id === open) ?? CASES[0]

  return (
    <div className="hub-sheet">
      <PageHeader
        title="เมื่อพบคนล้ม"
        subtitle="ตั้งสติ แล้วทำตามทีละขั้น ข้อมูลจากหน่วยงานด้านสาธารณสุข (ดูแหล่งที่มาท้ายหน้า)"
      />

      {/* A note, not a button: the user dials 1669 on their own phone */}
      <p className="hub-call">
        <Phone className="size-6 shrink-0" aria-hidden="true" />
        <span>
          ต้องการความช่วยเหลือฉุกเฉิน ให้โทร <b>1669</b> การแพทย์ฉุกเฉิน
        </span>
      </p>

      <div className="hub-aid">
        <div>
          <Card title="1. ตั้งสติและประเมินก่อน">
            <Steps items={FIRST_STEPS} />
          </Card>
          <Card title="2. ผู้ล้มเป็นอย่างไร" sub="เลือกสิ่งที่พบ">
            <div className="hub-choices md:grid-cols-2" role="group" aria-label="อาการที่พบ">
              {CASES.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === open}
                  onClick={() => setOpen(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div key={open} className="animate-rise-in" aria-live="polite">
              <h3 className="mb-3 mt-5 text-lg font-semibold text-ink">{current.title}</h3>
              <Steps items={current.steps} numbered />
            </div>
          </Card>
          <Card title="3. หลังจากนั้น">
            <Steps items={AFTER} />
          </Card>
        </div>
        <div>
          <Card title="ถ้าศีรษะกระแทก" danger>
            <p className="mb-3 text-ink-muted">
              ใน 24 ชั่วโมงแรกควรมีคนอยู่ใกล้ชิด และปลุกทุก 2–4 ชั่วโมง ถ้ามีอาการต่อไปนี้ ให้รีบพบแพทย์ทันที
              <Cite ids={[4]} />
            </p>
            <Steps items={HEAD_SIGNS.map((t) => [t, []])} />
          </Card>
          <Card title="สิ่งที่ไม่ควรทำ">
            <Steps items={DONTS} />
          </Card>
        </div>
      </div>

      <Card title="แหล่งที่มา">
        <ol className="space-y-2 text-[14.5px] text-ink-muted">
          {SOURCES.map((s) => (
            <li key={s.id} id={`source-${s.id}`} className="flex scroll-mt-24 gap-2">
              <span className="text-ink-subtle">[{s.id}]</span>
              <span className="min-w-0">
                {s.org}. “{s.title}”{s.date ? ` (${s.date})` : ''}.{' '}
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-accent-strong underline-offset-2 hover:underline"
                >
                  {s.url}
                </a>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-ink-subtle">
          เข้าถึงเมื่อ {ACCESSED} เป็นคำแนะนำเบื้องต้น ไม่แทนคำวินิจฉัยของแพทย์
          หากไม่แน่ใจให้ขอความช่วยเหลือจากหน่วยแพทย์ฉุกเฉิน
        </p>
      </Card>
    </div>
  )
}

/** @param {{ items: (string | number[])[][], numbered?: boolean }} props */
function Steps({ items, numbered = false }) {
  const List = numbered ? 'ol' : 'ul'
  return (
    <List className={numbered ? 'hub-steps-list' : 'hub-dots'}>
      {items.map(([text, ids]) => (
        <li key={/** @type {string} */ (text)}>
          <span>
            {text}
            <Cite ids={/** @type {number[]} */ (ids)} />
          </span>
        </li>
      ))}
    </List>
  )
}

/** Numbered marks that jump to the sources list. @param {{ ids: number[] }} props */
function Cite({ ids }) {
  return (
    <sup className="ml-0.5 whitespace-nowrap text-xs font-semibold">
      {ids.map((id) => (
        <a
          key={id}
          href={`#source-${id}`}
          className="text-accent-strong hover:underline"
          aria-label={`แหล่งที่มาที่ ${id}`}
        >
          [{id}]
        </a>
      ))}
    </sup>
  )
}
