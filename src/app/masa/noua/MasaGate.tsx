'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { LEVELS, STORAGE_KEY, parseSavedProgress, REPS_PER_LESSON, type SavedProgress } from '@/lib/levels'
import MasaNativa from './MasaNativa'
import MasaSwitch from '../MasaSwitch'
import s from './noua.module.css'

// Masa de lucru: implicit se vede masa eic-self (aplicația originală, în iframe).
// Butonul „Masa nouă” (blocat până se introduce codul 5 în intro) o înlocuiește cu masa
// nativă (motorul EiC local); apoi butonul devine „Masa self” și revine la eic-self.
const MASA_SELF_URL = 'https://eic-self.vercel.app/en'

type State = { loaded: false } | { loaded: true; done: boolean; pct: number; unlocked: boolean }

// Accesul la masa de lucru se deschide doar după ce utilizatorul termină TOATE lecțiile
// (același semnal ca în /learn: `allDone`; ca rezervă, toate coloanele din toate nivelurile
// au REPS_PER_LESSON stele).
function readProgress(): { done: boolean; pct: number; unlocked: boolean } {
  try {
    // Codul 5 din intro (/learn) deblochează tot, inclusiv masa
    const unlockAll = localStorage.getItem('eic-unlock-all') === '1'
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { done: unlockAll, pct: 0, unlocked: unlockAll }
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
      unlocked: unlockAll,
    }
  } catch {
    return { done: false, pct: 0, unlocked: false }
  }
}

export default function MasaGate() {
  const [state, setState] = useState<State>({ loaded: false })
  // Ce masă e pe ecran: „self” (eic-self, implicit) sau „nou” (masa nativă)
  const [view, setView] = useState<'self' | 'nou'>('self')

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
        <MasaSwitch />
      </main>
    )
  }

  const unlocked = state.unlocked
  return (
    <main className={s.wrap}>
      <div className={s.bar}>
        <Link href="/learn">Learn</Link>
        <span className={s.center}>
          <span className={s.brand}>Masa de lucru</span>
          <button
            type="button"
            className={`${s.switchBtn} ${unlocked ? '' : s.switchLocked}`}
            disabled={!unlocked}
            onClick={() => setView(v => (v === 'self' ? 'nou' : 'self'))}
            title={unlocked ? undefined : 'Se deblochează cu codul 5 din intro'}
          >
            {!unlocked && <span aria-hidden="true">🔒 </span>}
            {view === 'self' ? 'Masa nouă' : 'Masa self'}
          </button>
        </span>
        <span />
      </div>
      {/* iframe-ul rămâne montat (doar ascuns) ca masa self să-și păstreze textul la comutare */}
      <iframe
        className={s.frame}
        style={view === 'self' ? undefined : { display: 'none' }}
        src={MASA_SELF_URL}
        title="Masa de lucru EiC (self)"
        allow="clipboard-read; clipboard-write; autoplay"
      />
      {view === 'nou' && unlocked && <MasaNativa />}
      <MasaSwitch />
    </main>
  )
}
