'use client'

import Link from 'next/link'
import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEffect, useRef, useState } from 'react'
import WordRenderer from '@/components/WordRenderer'
import { useColorizer } from '@/lib/useColorizer'
import type { RenderNode } from '@/lib/renderNode'
import { LEVELS, STORAGE_KEY, parseSavedProgress, REPS_PER_LESSON, type SavedProgress } from '@/lib/levels'
import s from './page.module.css'

// Masa de lucru NATIVĂ: editor cu text colorat (useColorizer + WordRenderer), fără iframe.
const TEXT_KEY = 'eic-masa-text'

// Transcrierea IPA a unui cuvânt, din sunetele nodurilor (s = forma de afișare a sunetului)
function ipaOf(nodes: RenderNode[]): string {
  return '/' + nodes.map(n => n.s ?? '').join('') + '/'
}

type State = { loaded: false } | { loaded: true; done: boolean; pct: number }

// Accesul la masa de lucru se deschide doar după ce utilizatorul termină TOATE lecțiile
// (același semnal ca în /learn: `allDone`; ca rezervă, toate coloanele din toate nivelurile
// au REPS_PER_LESSON stele).
function readProgress(): { done: boolean; pct: number } {
  try {
    // Codul 5 din intro (/learn) deblochează tot, inclusiv masa
    const unlockAll = localStorage.getItem('eic-unlock-all') === '1'
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { done: unlockAll, pct: 0 }
    const p = parseSavedProgress(raw) as Partial<SavedProgress>
    const stars = Array.isArray(p.starsEarned) ? p.starsEarned : []
    let total = 0
    let max = 0
    let complete = true
    LEVELS.forEach((lvl, li) => {
      lvl.lessons.forEach((_, ci) => {
        max += REPS_PER_LESSON
        const v = Math.min(stars[li]?.[ci] ?? 0, REPS_PER_LESSON)
        total += v
        if (v < REPS_PER_LESSON) complete = false
      })
    })
    return {
      done: unlockAll || p.allDone === true || complete,
      pct: max ? Math.round((total / max) * 100) : 0,
    }
  } catch {
    return { done: false, pct: 0 }
  }
}

export default function MasaGate() {
  const [state, setState] = useState<State>({ loaded: false })
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  // Editorul: text în casetă (Edit), culorile se văd direct; butoanele de jos: EIC / Show IPA
  const { tokens, onInput } = useColorizer()
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<'eic' | 'ipa'>('eic')
  const [empty, setEmpty] = useState(true)
  const handleInput = (v: string) => {
    setEmpty(v.length === 0)
    onInput(v)
    try { localStorage.setItem(TEXT_KEY, v) } catch {}
  }
  // Textul de lucru se păstrează între vizite
  useEffect(() => {
    if (!state.loaded || !state.done) return
    try {
      const saved = localStorage.getItem(TEXT_KEY)
      if (saved && taRef.current) { taRef.current.value = saved; setEmpty(false); onInput(saved) }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loaded, state.loaded && state.done])

  const rendered = tokens.map((tok, i) => {
    if (tok.isWhitespace) return <span key={i}>{tok.raw}</span>
    if (tok.isPunct) return <span key={i} className="eic-punct">{tok.raw}</span>
    if (!tok.nodes) return <span key={i} className="eic-plain">{tok.raw}</span>
    if (mode === 'ipa') return <span key={i} className={s.ipaWord}>{ipaOf(tok.nodes)}</span>
    return <span key={i}><WordRenderer nodes={tok.nodes} wordStr={tok.raw} /></span>
  })

  // Stratul se închide singur după 10 secunde (timerul repornește la fiecare deschidere)
  useEffect(() => {
    if (!layer) return
    const id = setTimeout(() => setLayer(null), 10000)
    return () => clearTimeout(id)
  }, [layer])

  useEffect(() => {
    setState({ loaded: true, ...readProgress() })
  }, [])

  // Fără flash de conținut greșit până nu citim progresul din localStorage.
  if (!state.loaded) return <main className={s.wrap} />

  if (!state.done) {
    return (
      <main className={s.wrap}>
        <div className={s.bar}>
          <Link href="/learn">Learn</Link>
          <span className={s.brand}>Masa de lucru</span>
          <span />
        </div>
        <div className={s.lock}>
          <div className={s.lockIcon} aria-hidden="true">🔒</div>
          <h1 className={s.lockTitle}>Masa de lucru se deschide după lecții</h1>
          <p className={s.lockText}>
            Termină toate lecțiile și primești acces la masa de lucru.
          </p>
          <div className={s.meter} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.pct}>
            <div className={s.meterFill} style={{ width: `${state.pct}%` }} />
          </div>
          <p className={s.lockPct}>{state.pct}% din lecții</p>
          <Link href="/learn" className={s.lockBtn}>
            {state.pct > 0 ? 'Continuă lecțiile' : 'Începe lecțiile'}
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className={s.wrap}>
      <div className={s.bar}>
        <Link href="/learn">Learn</Link>
        <span className={s.brand}>Masa de lucru</span>
        <span />
      </div>
      <div className={s.palette}>
        <VowelPalette fill onOpenVowels={() => setLayer('v')} onOpenConsonants={() => setLayer('c')} />
      </div>
      {layer && (
        <div className={s.layer} role="dialog" aria-label={layer === 'v' ? 'Vocale' : 'Consoane'}>
          <button type="button" className={s.layerClose} onClick={() => setLayer(null)} aria-label="Închide">✕</button>
          <div className={s.layerBody}>
            {layer === 'v' ? <VowelPalette fill /> : <ConsonantPalette fill />}
          </div>
        </div>
      )}
      <div className={s.paletteSide}>
        <VowelPalette side />
      </div>
      <div className={s.paletteSideR}>
        <ConsonantPalette side />
      </div>
      <div className={s.stage}>
        <div className={s.box} onClick={() => mode === 'eic' && taRef.current?.focus()}>
          <div className={s.boxInner}>
            <div className={s.hl} aria-hidden={mode === 'eic'}>
              {empty ? <span className={s.ph}>Enter text</span> : rendered}
            </div>
            <textarea
              ref={taRef}
              className={s.ta}
              hidden={mode === 'ipa'}
              onChange={e => handleInput(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              aria-label="Enter text"
            />
          </div>
        </div>
        <div className={s.actions} role="group" aria-label="Mod afișare">
          <button type="button" className={`${s.act} ${mode === 'eic' ? s.actOn : ''}`} aria-pressed={mode === 'eic'} onClick={() => setMode('eic')}>
            EIC
          </button>
          <button type="button" className={`${s.act} ${mode === 'ipa' ? s.actOn : ''}`} aria-pressed={mode === 'ipa'} onClick={() => setMode('ipa')}>
            Show IPA
          </button>
        </div>
      </div>
    </main>
  )
}
