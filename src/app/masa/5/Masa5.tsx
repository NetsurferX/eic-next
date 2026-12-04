'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEicBridge } from '@/lib/eicBridge'
import MasaSwitch from '../MasaSwitch'
import s from '../3/masa3.module.css'
import f from './masa5.module.css'

// M5 = M1 (masa eic-self, deschisă fără cod) cu tot ce s-a adăugat — paletele native legate prin punte de
// butoanele din eic-self, prin proxy-ul /self (fără acces la eic-self) — dar cu designul de la M3
// (bara cu „Learn” / „← Go to EiC”, paletele M3 cu straturile de pe telefon, caseta cu chenar).
const MASA_URL = '/self/en'
const MASA_URL_DIRECT = 'https://eic-self.vercel.app/en'   // /masa/5?direct=1 → fără proxy și fără punte

export default function Masa5() {
  // Calibrare telefon: /masa/5?crop=450 ; calculator: /masa/5?cropd=380
  const [crop, setCrop] = useState<string | null>(null)
  const [cropD, setCropD] = useState<string | null>(null)
  const [nativeSound, setNativeSound] = useState(false)
  const [frameSrc, setFrameSrc] = useState(MASA_URL)
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const c = q.get('crop')
    if (c && /^\d{2,4}$/.test(c)) setCrop(c)
    const d = q.get('cropd')
    if (d && /^\d{2,4}$/.test(d)) setCropD(d)
    if (q.get('direct') === '1') setFrameSrc(MASA_URL_DIRECT)
    if (q.get('sound') === 'native') setNativeSound(true)
  }, [])

  const frameRef = useRef<HTMLIFrameElement>(null)
  const { press } = useEicBridge(frameRef, { forceNativeSound: nativeSound })

  // Stratul de pe telefon se închide singur după 10 secunde (ca la M3)
  useEffect(() => {
    if (!layer) return
    const id = setTimeout(() => setLayer(null), 10000)
    return () => clearTimeout(id)
  }, [layer])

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
      <div className={s.palette}>
        <VowelPalette fill onPress={press} onOpenVowels={() => setLayer('v')} onOpenConsonants={() => setLayer('c')} />
      </div>
      {layer && (
        <div className={s.layer} role="dialog" aria-label={layer === 'v' ? 'Vocale' : 'Consoane'}>
          <button type="button" className={s.layerClose} onClick={() => setLayer(null)} aria-label="Închide">✕</button>
          <div className={s.layerBody}>
            {layer === 'v' ? <VowelPalette fill onPress={press} /> : <ConsonantPalette fill onPress={press} />}
          </div>
        </div>
      )}
      <div className={s.paletteSide}><VowelPalette side onPress={press} /></div>
      <div className={s.paletteSideR}><ConsonantPalette side onPress={press} /></div>
      <div className={s.stage}>
        <div
          className={`${s.box} ${f.boxFrame}`}
          style={{ ...(crop ? { '--crop': `${crop}px` } : null), ...(cropD ? { '--crop-d': `${cropD}px` } : null) } as React.CSSProperties}
        >
          <iframe
            ref={frameRef}
            className={f.frame}
            src={frameSrc}
            title="Masa de lucru EiC"
            allow="clipboard-read; clipboard-write; autoplay"
          />
        </div>
      </div>
    </main>
  )
}
