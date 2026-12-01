'use client'

// Coloana „wa": stilul fiecărei litere (negru–galben–negru pentru „wa", verde pentru „a", gri pentru literele mute).
// Partajat între pagina /learn (coloana) și jocul „Vulpea la pescuit" (peștele de la nivelul 3), ca același cuvânt
// să arate IDENTIC în ambele și să aibă aceeași literă-țintă (ex. „someone": al doilea „o", nu primul).

import { COLOR_SILENT } from '@/lib/renderNode'
import { tricolorLetterStyle, bandsFor, underlineColorFor } from '@/lib/tricolorStyle'
import { LEVELS } from '@/lib/levels'

// Cuvinte din coloana „wa" cu stil pe fiecare literă (cerut explicit):
//   wa     = stilul simbolului wa (negru–galben–negru; subliniat doar în cuvintele cu mai multe silabe)
//   a      = verde ca simbolul „a”, subliniat
//   silent = gri (litera e mută)
export type WaSeg = { t: string; k: 'plain' | 'wa' | 'a' | 'silent'; g?: string }   // g = glifă afișată în loc de t (ex. ƈ pentru c → /s/)
export const WA_STYLED_WORDS: Record<string, WaSeg[]> = {
  once:      [{ t: 'o', k: 'wa' }, { t: 'n', k: 'plain' }, { t: 'c', k: 'plain', g: 'ƈ' }, { t: 'e', k: 'silent' }],   // c → /s/: cârlig ca la „cent” (coloana s)
  one:       [{ t: 'o', k: 'wa' }, { t: 'n', k: 'plain' }, { t: 'e', k: 'silent' }],
  someone:   [{ t: 's', k: 'plain' }, { t: 'o', k: 'a' }, { t: 'm', k: 'plain' }, { t: 'e', k: 'silent' }, { t: 'o', k: 'wa' }, { t: 'n', k: 'plain' }, { t: 'e', k: 'silent' }],
  croissant: [{ t: 'cr', k: 'plain' }, { t: 'oi', k: 'wa' }, { t: 'ss', k: 'plain' }, { t: 'a', k: 'a' }, { t: 'nt', k: 'plain' }],
}

// Numărătoare grosieră de silabe, doar ca să decidem dacă un cuvânt e
// monosilabic (caz în care sublinierea accentului dispare complet — regula
// 4.2 din protocolul fonologic — dar culoarea rămâne).
export function countSyllables(word: string): number {
  const w = word.toLowerCase()
  const groups = w.match(/[aeiouy]+/g)
  let count = groups ? groups.length : 1
  if (w.endsWith('e') && !w.endsWith('le') && count > 1) count--
  return Math.max(count, 1)
}

// [început, sfârșit) al literelor-țintă „wa" dintr-un cuvânt stilat (ex. someone → [4, 5]: al doilea „o").
export function waTargetRange(text: string): [number, number] | undefined {
  const segs = WA_STYLED_WORDS[text.toLowerCase()]
  if (!segs) return undefined
  let off = 0
  for (const s of segs) {
    if (s.k === 'wa') return [off, off + s.t.length]
    off += s.t.length
  }
  return undefined
}

// `pulse` (doar în joc, nivelul 3, până la apăsarea corectă): literele-țintă „wa" rămân neutre, subțiri, și oscilează
// (clasa `eic-pulse`, animația o definește părintele); restul literelor își păstrează stilul din coloană.
export function StyledWaWord({ text, segs, isLocked, isPlaying, pulse }: { text: string; segs: WaSeg[]; isLocked?: boolean; isPlaying?: boolean; pulse?: boolean }) {
  const bands = bandsFor('wa')
  const polysyllabic = countSyllables(text) > 1
  const aColor = LEVELS[0].lessons[0].color   // verdele simbolului „a”
  return (
    <>
      {segs.map((s, i) => {
        if (s.k === 'plain') return <span key={i}>{s.g ?? s.t}</span>
        if (s.k === 'silent') return <span key={i} style={{ color: COLOR_SILENT }}>{s.t}</span>
        if (pulse && s.k === 'wa') return [...s.t].map((ch, j) => <span key={`${i}-${j}`} className="eic-pulse">{ch}</span>)
        if (isLocked) return <span key={i} className="lesson-word-mark">{s.t}</span>   // coloanele blocate: fără gradient
        if (s.k === 'a') {
          return (
            <span
              key={i}
              style={{
                color: aColor,
                textDecoration: 'underline',
                textDecorationColor: aColor,
                textUnderlineOffset: '4.7px',
                textDecorationThickness: '2px',
              }}
            >{s.t}</span>
          )
        }
        return [...s.t].map((ch, j) => (
          <span
            key={`${i}-${j}`}
            style={{
              ...tricolorLetterStyle(2, 1, bands ?? undefined),
              ...(isPlaying ? { filter: 'drop-shadow(0 0 3px #fff) drop-shadow(0 0 8px #FCD116)' } : {}),
              ...(polysyllabic
                ? {
                    textDecoration: 'underline',
                    textDecorationColor: underlineColorFor(bands!),
                    textUnderlineOffset: '4.7px',
                    textDecorationThickness: '2px',
                  }
                : {}),
            }}
          >{ch}</span>
        ))
      })}
    </>
  )
}
