'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { speakWord } from '@/lib/speak'
import type { Accent } from '@/lib/levels'
import type { RenderNode } from '@/lib/renderNode'
import WordRenderer from '@/components/WordRenderer'
import { Mascot } from './Mascot'
import { ringify } from '@/components/SymbolText'
import { tricolorLetterStyle, bandsCssVertical, type Bands } from '@/lib/tricolorStyle'

export interface DemoWord {
  text: string
  mark?: string          // substring-ul care poartă sunetul (ex. 'u' în 'bug', 'gh' în 'laugh')
  nodes?: RenderNode[]   // dacă există: cuvântul se randează cu motorul real (culori, subliniere); mark-ul e subțire până la absorbție
  accent?: Accent        // override de accent pentru acest cuvânt
  markAfter?: string     // cum se scrie mark-ul DUPĂ absorbție (ex. y → ỷ la coloana oi)
  leadColor?: string     // vocalele (a,e,i,o,u,w,y) lipite chiar înaintea mark-ului au culoarea asta de la început (ex. o roz în „boy", unde ținta e doar y)
}

interface Props {
  phoneme: string        // simbolul de bază afișat sus (ex. 'a', 'f')
  words: DemoWord[]      // cuvintele demo, de sus în jos
  color: string          // culoarea EiC a sunetului
  bands?: Bands          // sunete tricolore (ex. əw): simbolul, pătratul și literele-țintă primesc stilul tricolor, ca în capul coloanei
  matchWord?: string     // text TTS / înregistrare pt. sunetul izolat; dacă lipsește, primul cuvânt
  accent: Accent
  onComplete: () => void
}

type Phase = 'sound' | 'flow' | 'word' | 'done'

const REPS = 3
const GAP_MS = 380
const START_DELAY_MS = 500
const FLOW_MS = 1300
const SQUARE_PX = 26
const MARK_SEL = '[data-mark], .eic-pulse, .eic-pulse-keep'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function pulse(els: Iterable<Element | null | undefined>) {
  if (reduced()) return
  for (const el of els) {
    el?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.32)', offset: 0.35 },
        { transform: 'scale(.96)', offset: 0.65 },
        { transform: 'scale(1)' },
      ],
      { duration: 520, easing: 'ease-in-out' },
    )
  }
}

// Vocalele de la finalul lui `before` primesc `leadColor` (dacă e dat); restul rămâne neschimbat.
function leadSplit(before: string, leadColor?: string) {
  if (!leadColor) return before
  const m = before.match(/[aeiouwy]+$/i)
  if (!m) return before
  const head = before.slice(0, before.length - m[0].length)
  return (<>{head}<span style={{ color: leadColor }}>{m[0]}</span></>)
}

function unionCenter(els: Element[]) {
  const rs = els.map(e => e.getBoundingClientRect())
  const l = Math.min(...rs.map(r => r.left)), r = Math.max(...rs.map(r => r.right))
  const t = Math.min(...rs.map(r => r.top)), b = Math.max(...rs.map(r => r.bottom))
  return { x: (l + r) / 2, y: (t + b) / 2 }
}

// Un singur ecran „Un sunet nou":
//  1. 'sound' — simbolul colorat pulsează și se aude de 3 ori (literele-țintă subțiri din cuvinte pulsează odată cu el).
//  2. 'flow'  — din simbol curge câte un pătrat colorat spre fiecare literă/grup țintă; abia după absorbție se colorează.
//  3. 'word'  — fiecare cuvânt se aude de 3 ori; simbolul și TOATE literele-țintă pulsează împreună în ritmul rostirii.
//  4. 'done'  — vulpea aplaudă; „ok".
// Literele-țintă sunt aliniate pe verticală sub simbol.
export function OnboardingSoundIntro({ phoneme, words, color, bands, matchWord, accent, onComplete }: Props) {
  const [phase, setPhase] = useState<Phase>('sound')
  const [absorbed, setAbsorbed] = useState(false)
  // START → (animația rulează: STOP) → la final ↻ (reia)
  const [playing, setPlaying] = useState(false)
  const [played, setPlayed] = useState(false)

  const cardRef = useRef<HTMLDivElement>(null)
  const symRef = useRef<HTMLSpanElement>(null)
  const wrapRefs = useRef<(HTMLSpanElement | null)[]>([])
  const sqRefs = useRef<(HTMLSpanElement | null)[]>([])
  const wordsRef = useRef(words)
  wordsRef.current = words

  const sig = words.map(w => `${w.text}|${w.mark ?? ''}`).join(',')
  const nodeSig = words.map(w => (w.nodes ? 1 : 0)).join('')

  const targetsOf = (wi: number): HTMLElement[] =>
    Array.from(wrapRefs.current[wi]?.querySelectorAll<HTMLElement>(MARK_SEL) ?? [])

  // Aliniază literele-țintă sub simbol (măsurat; compensează scara animației de intrare a cardului).
  useLayoutEffect(() => {
    const card = cardRef.current, sym = symRef.current
    if (!card || !sym) return
    wordsRef.current.forEach((_, wi) => {
      const wrap = wrapRefs.current[wi]
      const ts = targetsOf(wi)
      if (!wrap || !ts.length) return
      wrap.style.transform = ''
      const s = card.getBoundingClientRect().width / (card.offsetWidth || 1) || 1
      const sc = unionCenter([sym]), mc = unionCenter(ts)
      wrap.style.transform = `translateX(${(sc.x - mc.x) / s}px)`
    })
  }, [absorbed, nodeSig, sig])

  useEffect(() => {
    if (!playing) return
    let cancelled = false
    let stop: (() => void) | null = null
    const anims: Animation[] = []
    const timers: ReturnType<typeof setTimeout>[] = []
    const sleep = (ms: number) => new Promise<void>(res => { timers.push(setTimeout(res, ms)) })
    const frames = () => new Promise<void>(res => requestAnimationFrame(() => requestAnimationFrame(() => res())))

    const say = async (text: string, acc: Accent, onStart: () => void) => {
      if (cancelled) return
      onStart()
      const s = speakWord(text, { accent: acc })
      stop = s.stop
      await Promise.race([s.promise, sleep(4500)])
    }

    const flow = async () => {
      const card = cardRef.current, sym = symRef.current
      if (!card || !sym) return
      const s = card.getBoundingClientRect().width / (card.offsetWidth || 1) || 1
      const c = card.getBoundingClientRect()
      const a = unionCenter([sym])
      const ax = (a.x - c.left) / s - SQUARE_PX / 2
      const ay = (a.y - c.top) / s - SQUARE_PX / 2
      wordsRef.current.forEach((_, wi) => {
        const sq = sqRefs.current[wi], ts = targetsOf(wi)
        if (!sq || !ts.length) return
        const m = unionCenter(ts)
        const bx = (m.x - c.left) / s - SQUARE_PX / 2
        const by = (m.y - c.top) / s - SQUARE_PX / 2
        anims.push(sq.animate(
          [
            { transform: `translate(${ax}px, ${ay}px) scale(.3)`, opacity: 0 },
            { transform: `translate(${ax}px, ${ay}px) scale(1)`, opacity: 1, offset: 0.18 },
            { transform: `translate(${bx}px, ${by}px) scale(1)`, opacity: 1, offset: 0.86 },
            { transform: `translate(${bx}px, ${by}px) scale(.15)`, opacity: 0 },
          ],
          { duration: FLOW_MS, easing: 'ease-in-out', fill: 'forwards' },
        ))
      })
      await sleep(FLOW_MS + 100)
    }

    const run = async () => {
      setPhase('sound'); setAbsorbed(false)
      await sleep(START_DELAY_MS)
      const ws = wordsRef.current
      if (!ws.length) return

      // 1. sunetul izolat ×3 — simbolul pulsează; literele-țintă subțiri pulsează odată cu el
      const isolated = matchWord ?? ws[0].text
      for (let r = 0; r < REPS; r++) {
        await say(isolated, ws[0].accent ?? accent, () => {
          pulse([symRef.current])
          ws.forEach((w, wi) => { if (w.nodes) pulse(targetsOf(wi)) })
        })
        if (cancelled) return
        await sleep(GAP_MS)
      }
      if (cancelled) return

      // 2. pătratele curg din simbol în literele-țintă
      setPhase('flow')
      await flow()
      if (cancelled) return
      setAbsorbed(true)
      await frames()
      if (cancelled) return
      pulse(ws.flatMap((_, wi) => targetsOf(wi)))
      await sleep(450)
      if (cancelled) return

      // 3. fiecare cuvânt ×3, simbol + literă-țintă pulsează în ritm
      setPhase('word')
      for (let wi = 0; wi < ws.length; wi++) {
        for (let r = 0; r < REPS; r++) {
          await say(ws[wi].text, ws[wi].accent ?? accent, () => { pulse([symRef.current]); ws.forEach((_, k) => pulse(targetsOf(k))) })
          if (cancelled) return
          await sleep(GAP_MS)
        }
      }
      if (!cancelled) { setPhase('done'); setPlayed(true); setPlaying(false) }
    }
    void run()

    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      stop?.()
      anims.forEach(a => a.cancel())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, matchWord, accent, playing])

  // STOP: oprește tot (cleanup-ul efectului anulează sunetul/animațiile) și readuce cardul la starea inițială
  const handlePlayToggle = () => {
    if (playing) { setPlaying(false); setPhase('sound'); setAbsorbed(false); setPlayed(true) }
    else { setPlaying(true) }
  }

  const foxState = phase === 'done' ? 'clapping' : phase === 'sound' ? 'pointing' : 'idle'

  return (
    <div className="sound-intro-card sound-intro-card--flow" ref={cardRef}>
      <Mascot state={foxState} size={72} className="sound-intro-mascot" />
      <p className="sound-intro-label">Un sunet nou</p>

      <span
        ref={symRef}
        className={`sound-intro-phoneme sound-flow-phoneme${bands ? ' lesson-letter' : ''}`}
        style={bands
          // identic cu capul coloanei: lessonSymbolTextStyle → tricolorLetterStyle(8, 0.7, benzi), font sans italic bold
          ? { ...tricolorLetterStyle(8, 0.7, bands), fontFamily: 'var(--font-sans)', fontStyle: 'italic', fontWeight: 700 }
          : { color }}
      >
        {ringify(phoneme)}
      </span>

      <div className="sound-flow-words">
        {words.map((w, wi) => {
          const i = w.mark ? w.text.indexOf(w.mark) : -1
          const hasMark = i >= 0 && !!w.mark
          return (
            <div className="sound-intro-word sound-flow-word" key={w.text}>
              <span
                ref={el => { wrapRefs.current[wi] = el }}
                className={`sound-flow-wordwrap${absorbed ? '' : ' is-neutral'}`}
              >
                {w.nodes && hasMark ? (
                  <WordRenderer
                    nodes={w.nodes}
                    wordStr={w.text}
                    pulseRange={[i, i + w.mark!.length]}
                    pulseKeep={absorbed}
                  />
                ) : hasMark ? (
                  <>
                    {leadSplit(w.text.slice(0, i), w.leadColor)}
                    <span data-mark className="sound-flow-mark" style={absorbed && !bands ? { color } : undefined}>
                      {absorbed && w.markAfter ? w.markAfter : bands
                        // fiecare literă-vocală își ia propriul ciclu tricolor complet (ca MarkedWord din /learn)
                        ? [...w.mark!].map((ch, k) => (
                            <span key={k} style={absorbed && /[aeiouwy]/i.test(ch) ? tricolorLetterStyle(2, 1, bands) : undefined}>{ch}</span>
                          ))
                        : w.mark}
                    </span>
                    {w.text.slice(i + w.mark!.length)}
                  </>
                ) : (
                  w.text
                )}
              </span>
            </div>
          )
        })}
      </div>

      {words.map((w, wi) => (
        <span
          key={`sq-${w.text}`}
          ref={el => { sqRefs.current[wi] = el }}
          className="sound-flow-square"
          style={{ background: bands ? bandsCssVertical(bands) : color }}
          aria-hidden="true"
        />
      ))}

      <button
        className={`sound-intro-btn sound-intro-play${!playing && played ? ' is-replay' : ''}`}
        style={{ background: color }}
        onClick={handlePlayToggle}
        aria-label={playing ? 'Stop' : played ? 'Reia' : 'Start'}
      >
        {playing
          ? <><span aria-hidden="true">■</span> STOP</>
          : played
            ? <span aria-hidden="true" className="sound-intro-replay-icon">↻</span>
            : <><span aria-hidden="true">▶</span> START</>}
      </button>

      <button className="sound-intro-btn" style={{ background: color }} onClick={onComplete}>
        ok
      </button>
    </div>
  )
}
