'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { LEVELS, STORAGE_KEY, parseSavedProgress, REPS_PER_LESSON, type SavedProgress } from '@/lib/levels'
import MasaNativa from './MasaNativa'
import MasaSwitch from '../MasaSwitch'
import { EXPORT_SLOT_ID } from '@/components/ExportInBar'
import s from './masa3.module.css'

// Masa de lucru: implicit se vede masa eic-self (aplicația originală, în iframe).
// Butonul „Masa nouă” (blocat până se introduce codul 5 în intro) o înlocuiește cu masa
// nativă (motorul EiC local); apoi butonul devine „Masa self” și revine la eic-self.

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

  useEffect(() => {
    setState({ loaded: true, ...readProgress() })
  }, [])

  // Fără flash de conținut greșit până nu citim progresul din localStorage.
  if (!state.loaded) return <main className={s.wrap} />

  if (!state.unlocked) {
    return (
      <main className={s.wrap}>
        <div className={s.bar}>
          <div className={s.left}>
            <Link href="/learn" className={s.learn}>
              <span className={s.learnDesk}>Learn</span>
              <span className={s.learnPhone}>← Go to EiC</span>
            </Link>
          </div>
          <MasaSwitch />
        </div>
        <div className={s.lock}>
          <div className={s.lockIcon} aria-hidden="true">🔒</div>
          <h1 className={s.lockTitle}>Masa 3 se deschide cu codul 5 din intro</h1>
          <p className={s.lockText}>
            Introdu codul 5 în intro.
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
        <div className={s.left}>
          <Link href="/learn" className={s.learn}>
            <span className={s.learnDesk}>Learn</span>
            <span className={s.learnPhone}>← Go to EiC</span>
          </Link>
          <span id={EXPORT_SLOT_ID} style={{ display: 'contents' }} />
        </div>
        <MasaSwitch />
      </div>
      <MasaNativa />
    </main>
  )
}
