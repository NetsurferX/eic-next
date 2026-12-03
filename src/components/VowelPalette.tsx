'use client'

// Paleta de vocale a mesei de lucru, grupată: simple · laxe/scurte · diftongi · speciale.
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
  whiteSides?: boolean                // laterale cu chenar subțire (mărimea veche); sus/jos chenarul gros
}

const split = (c: string) => `linear-gradient(180deg, ${c} 0 68%, #000 68% 100%)`

const GROUPS: { name: string; items: Btn[] }[] = [
  { name: 'simple', items: [
    { id: 'a', lesson: 'a', text: 'a', color: '#008E40', border: '#008E40' },
    { id: 'e', lesson: 'e', text: 'e', color: '#EE5B00', border: '#EE5B00' },
    { id: 'i', lesson: 'i', text: 'i', color: '#CC0000', border: '#CC0000' },
    { id: 'o', lesson: 'o', text: 'o', color: '#FF70B8', border: '#FF70B8' },
    { id: 'u', lesson: 'u', text: 'u', color: '#7030A0', border: '#7030A0' },
    { id: 'schwa', lesson: 'schwa', text: 'ə', color: '#000000', border: '#000000' },
    { id: 'ae', lesson: 'ae', text: 'æ', color: '#00A2E0', border: '#00A2E0' },
  ] },
  // Vocale laxe/scurte: litera în culoarea vocalei, chenarul sus colorat și jos negru (dunga neagră)
  { name: 'laxe', items: [
    { id: 'ih', text: 'ɪ', color: '#CC0000', border: split('#CC0000') },
    { id: 'oh', text: 'ɒ', color: '#FF70B8', border: split('#FF70B8') },
    { id: 'uh', text: 'ʊ', color: '#7030A0', border: split('#7030A0') },
  ] },
  { name: 'diftongi', items: [
    { id: 'ou', lesson: 'ou', text: 'ə\u200Dw', color: '#CE1126', border: bandsCssVertical(TRICOLOR_BANDS),
      letter: tricolorLetterStyle(6) },
    { id: 'au', lesson: 'au', text: 'aw', color: '#23D300', border: '#23D300' },
    { id: 'ai', lesson: 'ai', text: 'aẏ', color: '#4472C4', border: '#4472C4' },
    { id: 'ju', lesson: 'ju', text: 'ẏu', color: '#833C0B', border: '#833C0B' },
  ] },
  { name: 'speciale', items: [
    { id: 'w', lesson: 'w', text: 'w', color: '#000000', border: '#000000' },
    { id: 'ei', lesson: 'ei', text: 'eẏ', color: '#00008B', border: '#00008B' },
    { id: 'wa', lesson: 'wa', text: 'wa', color: '#000000', border: bandsCssVertical(BLACK_YELLOW_BLACK),
      letter: tricolorLetterStyle(6, 1, BLACK_YELLOW_BLACK) },
    { id: 'uw', text: 'ű=w', color: '#000000', border: '#000000', whiteSides: true },
    { id: 'iy', text: 'ỉ=ỷ', color: '#CC0000', border: '#CC0000', whiteSides: true },
  ] },
]

function lessonById(id: string) {
  for (const lvl of LEVELS) for (const l of lvl.lessons) if (l.id === id) return l
  return null
}

const VOWEL_STRIPES = (() => {
  const cols = ['#008E40', '#EE5B00', '#CC0000', '#FF70B8', '#7030A0', '#00A2E0', '#000000']
  const n = cols.length
  return `linear-gradient(90deg, ${cols.map((c, i) => `${c} ${(i * 100) / n}% ${((i + 1) * 100) / n}%`).join(', ')})`
})()

export default function VowelPalette({ fill, side, onOpenVowels, onOpenConsonants }: {
  fill?: boolean; side?: boolean
  onOpenVowels?: () => void; onOpenConsonants?: () => void
}) {
  const [playing, setPlaying] = useState<string | null>(null)
  useEffect(() => { warmUpVoices() }, [])

  function play(b: Btn) {
    const l = b.lesson ? lessonById(b.lesson) : null
    if (!l) return                    // ű=w, ỉ=ỷ și vocalele laxe nu au (încă) sunet propriu
    setPlaying(b.id)
    const { promise } = speakWord(l.matchWord ?? l.letter, { accent: l.accent ?? 'en-US' })
    void promise.then(() => setPlaying(p => (p === b.id ? null : p)))
  }

  return (
    <div className={[s.card, fill ? s.fill : '', side ? s.side : ''].filter(Boolean).join(' ')}>
      {GROUPS.map((g, gi) => (gi > 0 && onOpenVowels) ? null : (
        <div key={g.name} className={s.group} role="group" aria-label={g.name}>
          {gi === 0 && onOpenVowels && onOpenConsonants && (
            <div className={s.barsRow}>
              <button type="button" className={s.bar} style={{ background: VOWEL_STRIPES }}
                onClick={onOpenVowels} aria-label="Deschide vocalele" />
              <button type="button" className={`${s.bar} ${s.barB}`} style={{ background: '#000' }}
                onClick={onOpenConsonants} aria-label="Deschide consoanele" />
            </div>
          )}
          {g.items.map(b => (
            <button
              key={b.id}
              type="button"
              className={(playing === b.id ? `${s.btn} ${s.on}` : s.btn) + (gi === 0 && onOpenVowels ? ` ${s.ghost}` : '')}
              tabIndex={gi === 0 && onOpenVowels ? -1 : undefined}
              aria-hidden={gi === 0 && onOpenVowels ? true : undefined}
              style={{
                background: `linear-gradient(#fff, #fff) padding-box, ${b.border} border-box`,
                ...(b.whiteSides ? { borderLeftWidth: 'var(--bw-thin)', borderRightWidth: 'var(--bw-thin)' } : null),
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
