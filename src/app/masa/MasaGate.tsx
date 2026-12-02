'use client'

import Link from 'next/link'
import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEffect, useRef, useState } from 'react'
import { LEVELS, STORAGE_KEY, parseSavedProgress, REPS_PER_LESSON, type SavedProgress } from '@/lib/levels'
import s from './page.module.css'

// Soluție TEMPORARĂ: masa de lucru e încă în aplicația originală (eic-self).
// O încadrăm aici; înlocuim iframe-ul cu o versiune nativă (useColorizer + WordRenderer)
// când e gata.
const MASA_URL = 'https://eic-self.vercel.app/en'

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
  // Calibrare telefon: /masa?crop=450 setează cât se taie din iframe (px)
  const [crop, setCrop] = useState<string | null>(null)
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('crop')
    if (c && /^\d{2,4}$/.test(c)) setCrop(c)
  }, [])
  // „Enter text” vine din iframe (alt domeniu, nu-l putem stiliza) → îl acoperim cu al nostru, până la primul clic în casetă
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [phGone, setPhGone] = useState(false)
  useEffect(() => {
    const onBlur = () => { if (document.activeElement === frameRef.current) setPhGone(true) }
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [])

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
        <a href={MASA_URL} target="_blank" rel="noopener noreferrer">
          Deschide separat ↗
        </a>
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
      <div className={s.stage} style={crop ? ({ '--crop': `${crop}px` } as React.CSSProperties) : undefined}>
        {!phGone && <div className={s.ph} aria-hidden="true">Enter text</div>}
        <iframe
          ref={frameRef}
          className={s.frame}
          src={MASA_URL}
          title="Masa de lucru EiC"
          allow="clipboard-read; clipboard-write; autoplay"
        />
      </div>
    </main>
  )
}
