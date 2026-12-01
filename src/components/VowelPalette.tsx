'use client'

// Paleta de vocale a mesei de lucru: 18 butoane.
// Fundal alb, litera în culoarea sunetului, chenar gros spre interior în aceeași culoare.
// Sunetele „întrerupte” (ɪ, ɒ, ʊ) au chenarul sus în culoarea vocalei și jos negru;
// əw are chenarul tricolor, iar wa negru–galben–negru (aceleași benzi ca în lecții).

import type { CSSProperties } from 'react'
import { BLACK_YELLOW_BLACK, TRICOLOR_BANDS, bandsCssVertical, tricolorLetterStyle } from '@/lib/tricolorStyle'
import s from './VowelPalette.module.css'

interface Btn {
  id: string
  text: string
  color: string                       // culoarea literei
  border: string                      // culoare sau gradient pentru chenar
  letter?: CSSProperties              // suprascrie stilul literei (benzi)
  hidden?: boolean                    // ascuns: rămâne un loc alb (acoperă butonul vechi de dedesubt)
  whiteSides?: boolean                // laterale albe: chenarul colorat doar sus și jos
}

const split = (c: string) => `linear-gradient(180deg, ${c} 0 68%, #000 68% 100%)`

const BUTTONS: Btn[] = [
  { id: 'a',   text: 'a',  color: '#008E40', border: '#008E40' },
  { id: 'e',   text: 'e',  color: '#EE5B00', border: '#EE5B00' },
  { id: 'i',   text: 'i',  color: '#CC0000', border: '#CC0000' },
  { id: 'ih',  text: 'ɪ',  color: '#CC0000', border: split('#CC0000'), hidden: true },
  { id: 'o',   text: 'o',  color: '#FF70B8', border: '#FF70B8' },
  { id: 'oh',  text: 'ɒ',  color: '#FF70B8', border: split('#FF70B8'), hidden: true },
  { id: 'u',   text: 'u',  color: '#7030A0', border: '#7030A0' },
  { id: 'uh',  text: 'ʊ',  color: '#7030A0', border: split('#7030A0'), hidden: true },
  { id: 'schwa', text: 'ə', color: '#000000', border: '#000000' },
  { id: 'ou',  text: 'ə\u200Dw', color: '#CE1126', border: bandsCssVertical(TRICOLOR_BANDS),
    letter: tricolorLetterStyle(6) },
  { id: 'au',  text: 'aw', color: '#23D300', border: '#23D300' },
  { id: 'ae',  text: 'æ',  color: '#00A2E0', border: '#00A2E0' },
  { id: 'ai',  text: 'aẏ', color: '#4472C4', border: '#4472C4' },
  { id: 'ei',  text: 'eẏ', color: '#00008B', border: '#00008B' },
  { id: 'ju',  text: 'ẏu', color: '#833C0B', border: '#833C0B' },
  { id: 'wa',  text: 'wa', color: '#000000', border: bandsCssVertical(BLACK_YELLOW_BLACK),
    letter: tricolorLetterStyle(6, 1, BLACK_YELLOW_BLACK) },
  { id: 'uw',  text: 'ű=w', color: '#000000', border: '#000000', whiteSides: true },
  { id: 'iy',  text: 'i=ẏ', color: '#CC0000', border: '#CC0000', whiteSides: true },
]

export default function VowelPalette({ onPick, fill }: { onPick?: (id: string, text: string) => void; fill?: boolean }) {
  return (
    <div className={fill ? `${s.card} ${s.fill}` : s.card}>
      <div className={s.grid}>
        {BUTTONS.map(b => b.hidden ? (
          <div key={b.id} className={s.hole} aria-hidden="true" />
        ) : (
          <button
            key={b.id}
            type="button"
            className={s.btn}
            style={{
              background: `linear-gradient(#fff, #fff) padding-box, ${b.border} border-box`,
              ...(b.whiteSides ? { borderLeftColor: '#fff', borderRightColor: '#fff' } : null),
            }}
            onClick={() => onPick?.(b.id, b.text)}
            aria-label={b.text}
          >
            <span className={s.letter} style={b.letter ?? { color: b.color }}>{b.text}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
