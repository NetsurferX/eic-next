'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import MasaNativa from './MasaNativa'
import s from './page.module.css'
import l from './legacy.module.css'

// Implicit: masa self (iframe către eic-self). Butonul „Masa nouă” (blocat până la
// codul 5 din intro) trece la masa nativă; apoi devine „Masa self” și revine la iframe.
const MASA_URL = 'https://eic-self.vercel.app/en'

export default function MasaView() {
  const [view, setView] = useState<'self' | 'nou'>('self')
  const [unlocked, setUnlocked] = useState(false)

  useEffect(() => {
    try { setUnlocked(localStorage.getItem('eic-unlock-all') === '1') } catch {}
  }, [])

  return (
    <main className={s.wrap}>
      <div className={s.bar}>
        <Link href="/">← English in Colours</Link>
        <span className={l.center}>
          <span className={s.brand}>Masa de lucru</span>
          <button
            type="button"
            className={`${l.switchBtn} ${unlocked ? '' : l.switchLocked}`}
            disabled={!unlocked}
            onClick={() => setView(v => (v === 'self' ? 'nou' : 'self'))}
            title={unlocked ? undefined : 'Se deblochează cu codul 5 din intro'}
          >
            {!unlocked && <span aria-hidden="true">🔒 </span>}
            {view === 'self' ? 'Masa nouă' : 'Masa self'}
          </button>
        </span>
        <a href={MASA_URL} target="_blank" rel="noopener noreferrer">
          Deschide separat ↗
        </a>
      </div>
      {/* iframe-ul rămâne montat (doar ascuns) ca masa self să-și păstreze textul la comutare */}
      <div className={s.stage} style={view === 'self' ? undefined : { display: 'none' }}>
        <iframe
          className={s.frame}
          src={MASA_URL}
          title="Masa de lucru EiC"
          allow="clipboard-read; clipboard-write; autoplay"
        />
      </div>
      {view === 'nou' && unlocked && (
        <div className={s.native}>
          <MasaNativa />
        </div>
      )}
    </main>
  )
}
