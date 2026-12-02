'use client'

// Paleta de vocale a mesei de lucru, grupată: simple · diftongi · speciale.
// Fundal alb, litera în culoarea sunetului, chenar gros spre interior în aceeași culoare.
// La apăsare se redă sunetul (înregistrarea sau vocea din speak.ts, același accent ca în lecții).

import { useEffect, useState, type CSSProperties } from 'react'
import { BLACK_YELLOW_BLACK, TRICOLOR_BANDS, bandsCssVertical, tricolorLetterStyle } from '@/lib/tricolorStyle'
import { LEVELS } from '@/lib/levels'
import { speakWord, warmUpVoices } from '@/lib/speak'
import s from './VowelPalette.module.css'

interface Btn {
  id: string
  lesson?: string                     // id-ul lecției din levels.ts (de unde vin sunetul și accentul)
  text: string
  color: string                       // culoarea literei
  border: string                      // culoare sau gradient pentru chenar
  letter?: CSSProperties              // suprascrie stilul literei (benzi)
  whiteSides?: boolean                // laterale albe: chenarul colorat doar sus și jos
}

const GROUPS: { name: string; items: Btn[] }[] = [
  { name: 'simple', items: [
    { id: 'a', lesson: 'a', text: 'a', color: '#008E40', border: '#008E40' },
    { id: 'e', lesson: 'e', text: 'e', color: '#EE5B00', border: '#EE5B00' },
    { id: 'i', lesson: 'i', text: 'i', color: '#CC0000', border: '#CC0000' },
    { id: 'o', lesson: 'o', text: 'o', color: '#FF70B8', border: '#FF70B8' },
    { id: 'u', lesson: 'u', text: 'u', color: '#7030A0', border: '#7030A0' },
    { id: 'ae', lesson: 'ae', text: 'æ', color: '#00A2E0', border: '#00A2E0' },
    { id: 'schwa', lesson: 'schwa', text: 'ə', color: '#000000', border: '#000000' },
  ] },
  { name: 'diftongi', items: [
    { id: 'ou', lesson: 'ou', text: 'ə\u200Dw', color: '#CE1126', border: bandsCssVertical(TRICOLOR_BANDS),
      letter: tricolorLetterStyle(6) },
    { id: 'au', lesson: 'au', text: 'aw', color: '#23D300', border: '#23D300' },
    { id: 'ai', lesson: 'ai', text: 'aẏ', color: '#4472C4', border: '#4472C4' },
    { id: 'ei', lesson: 'ei', text: 'eẏ', color: '#00008B', border: '#00008B' },
    { id: 'ju', lesson: 'ju', text: 'ẏu', color: '#833C0B', border: '#833C0B' },
  ] },
  { name: 'speciale', items: [
    { id: 'w', lesson: 'w', text: 'w', color: '#000000', border: '#000000' },
    { id: 'wa', lesson: 'wa', text: 'wa', color: '#000000', border: bandsCssVertical(BLACK_YELLOW_BLACK),
      letter: tricolorLetterStyle(6, 1, BLACK_YELLOW_BLACK) },
    { id: 'uw', text: 'ű=w', color: '#000000', border: '#000000', whiteSides: true },
    { id: 'iy', text: 'i=ẏ', color: '#CC0000', border: '#CC0000', whiteSides: true },
  ] },
]

function lessonById(id: string) {
  for (const lvl of LEVELS) for (const l of lvl.lessons) if (l.id === id) return l
  return null
}

export default function VowelPalette({ fill, side }: { fill?: boolean; side?: boolean }) {
  const [playing, setPlaying] = useState<string | null>(null)
  useEffect(() => { warmUpVoices() }, [])

  function play(b: Btn) {
    const l = b.lesson ? lessonById(b.lesson) : null
    if (!l) return                    // ű=w și i=ẏ nu au sunet propriu
    setPlaying(b.id)
    const { promise } = speakWord(l.matchWord ?? l.letter, { accent: l.accent ?? 'en-US' })
    void promise.then(() => setPlaying(p => (p === b.id ? null : p)))
  }

  return (
    <div className={[s.card, fill ? s.fill : '', side ? s.side : ''].filter(Boolean).join(' ')}>
      {GROUPS.map(g => (
        <div key={g.name} className={s.group} role="group" aria-label={g.name}>
          {g.items.map(b => (
            <button
              key={b.id}
              type="button"
              className={playing === b.id ? `${s.btn} ${s.on}` : s.btn}
              style={{
                background: `linear-gradient(#fff, #fff) padding-box, ${b.border} border-box`,
                ...(b.whiteSides ? { borderLeftColor: '#fff', borderRightColor: '#fff' } : null),
              }}
              onClick={() => play(b)}
              aria-label={b.text}
            >
              <span className={s.letter} style={b.letter ?? { color: b.color }}>{b.text}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
