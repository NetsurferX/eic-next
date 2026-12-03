'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import MasaNativa from './MasaNativa'
import s from './page.module.css'
import l from './legacy.module.css'

// Implicit: masa self (iframe către eic-self). Butonul „Masa nouă” (blocat până la
// codul 5 din intro) trece la masa nativă; apoi devine „Masa self” și revine la iframe.
const MASA_URL = 'https://eic-self.vercel.app/en'

export default function MasaView() {
  const [view, setView] = useState<'self' | 'nou'>('self')
  const [unlocked, setUnlocked] = useState(false)

  // Calibrare telefon: /masa?crop=450 setează cât se taie din iframe (px)
  const [crop, setCrop] = useState<string | null>(null)
  // Calibrare calculator: /masa?cropd=380
  const [cropD, setCropD] = useState<string | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const c = q.get('crop')
    if (c && /^\d{2,4}$/.test(c)) setCrop(c)
    const d = q.get('cropd')
    if (d && /^\d{2,4}$/.test(d)) setCropD(d)
  }, [])

  // „Enter text” vine din iframe (alt domeniu) → îl acoperim cu al nostru, până la primul clic în casetă
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [phGone, setPhGone] = useState(false)
  useEffect(() => {
    const onBlur = () => { if (document.activeElement === frameRef.current) setPhGone(true) }
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [])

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
      {/* Telefon: paleta nativă de vocale (cu sunet) deasupra iframe-ului */}
      {view === 'self' && (
        <div className={s.palette}>
          <VowelPalette fill />
        </div>
      )}
      {/* Calculator: vocale în stânga, consoane în dreapta (coloane verticale) */}
      {view === 'self' && (
        <>
          <div className={s.paletteSide}><VowelPalette side /></div>
          <div className={s.paletteSideR}><ConsonantPalette side /></div>
        </>
      )}
      <div
        className={s.stage}
        style={view === 'self'
          ? ({ ...(crop ? { '--crop': `${crop}px` } : null), ...(cropD ? { '--crop-d': `${cropD}px` } : null) } as React.CSSProperties)
          : { display: 'none' }}
      >
        {!phGone && <div className={s.ph} aria-hidden="true">Enter text</div>}
        <iframe
          ref={frameRef}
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
