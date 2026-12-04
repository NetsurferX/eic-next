'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import VowelPalette from '@/components/masa2/VowelPalette'
import ConsonantPalette from '@/components/masa2/ConsonantPalette'
import { useEicBridge } from '@/lib/eicBridge'
import MasaSwitch, { useMasaUnlocked } from '../MasaSwitch'
import sw from '../MasaSwitch.module.css'
import s from './masa2.module.css'

// Masa 2 = varianta de la 12:31 (azi): paletele native de vocale/consoane + iframe-ul eic-self 2×.
// eic-self e servit same-origin prin proxy (src/app/self) cu puntea injectată — fără acces la repo-ul eic-self.
// /masa/2?direct=1 → iframe direct către eic-self.vercel.app (fără punte).
const MASA_URL = '/self/en'
const MASA_URL_DIRECT = 'https://eic-self.vercel.app/en'

const STRIPES = (() => {
  const cols = ['#008E40', '#EE5B00', '#CC0000', '#FF70B8', '#7030A0', '#00A2E0', '#000000']
  return `linear-gradient(90deg, ${cols.map((c, i) => `${c} ${(i * 100) / cols.length}% ${((i + 1) * 100) / cols.length}%`).join(', ')})`
})()

export default function Masa2() {
  // Calibrare telefon: /masa/2?crop=450 ; calculator: /masa/2?cropd=380
  const [crop, setCrop] = useState<string | null>(null)
  const [cropD, setCropD] = useState<string | null>(null)
  const [nativeSound, setNativeSound] = useState(false)
  const [showText, setShowText] = useState(false)
  const [frameSrc, setFrameSrc] = useState(MASA_URL)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const c = q.get('crop')
    if (c && /^\d{2,4}$/.test(c)) setCrop(c)
    const d = q.get('cropd')
    if (d && /^\d{2,4}$/.test(d)) setCropD(d)
    if (q.get('direct') === '1') setFrameSrc(MASA_URL_DIRECT)
    if (q.get('text') === '1') setShowText(true)             // /masa/2?text=1 → casetă de text nativă (legată de eic-self)
    if (q.get('sound') === 'native') setNativeSound(true)   // /masa/2?sound=native → mereu sunetul nativ
  }, [])

  const frameRef = useRef<HTMLIFrameElement>(null)

  // Telefon: pe măsură ce casetele cu sunete intră sub meniu, din meniu cresc două bare (culoare + neagră).
  // Neagră → doar consoanele; colorată → vocalele și consoanele. Se strâng înapoi după 10 s sau la un nou tap.
  const BARS_H = 104   // 8 + 40 + 8 + 40 + 8
  const [grow, setGrow] = useState(0)
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  const [extra, setExtra] = useState(0)          // cât împinge în jos conținutul caseta deschisă (peste înălțimea barelor)
  const dockRef = useRef<HTMLDivElement>(null)
  const onScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (layer) { if (el.scrollTop < 20) setLayer(null); return }   // deschise: barele rămân întregi; la derulare înapoi sus se strâng
    const max = el.scrollHeight - el.clientHeight
    const g = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / (max * 0.92))) : 0   // complete înainte de capătul derulării
    setGrow(prev => (Math.abs(prev - g) < 0.01 ? prev : g))
  }
  useEffect(() => {
    if (!layer) return
    const id = setTimeout(() => setLayer(null), 10000)
    return () => clearTimeout(id)
  }, [layer])
  // Caseta deschisă se întinde în jos și împinge restul paginii (nu e strat peste pagină)
  useLayoutEffect(() => {
    if (!layer) { setExtra(0); return }
    const el = dockRef.current
    if (el) setExtra(Math.max(0, Math.ceil(el.clientHeight) - BARS_H))
  }, [layer])
  const unlocked = useMasaUnlocked()
  const { press, text, setText, ready } = useEicBridge(frameRef, { forceNativeSound: nativeSound, enabled: unlocked === true })

  // Telefon: vocalele și iframe-ul derulează împreună pe sub meniul fix. Iframe-ul (same-origin prin /self) își
  // pierde derularea internă și primește înălțimea conținutului; dacă nu se poate măsura, rămâne ca înainte.
  const [flowH, setFlowH] = useState<number | null>(null)
  useEffect(() => {
    const frame = frameRef.current
    if (!unlocked || !frame || frameSrc !== MASA_URL) return
    const mq = window.matchMedia('(max-width: 719px)')
    let ro: ResizeObserver | null = null
    const measure = () => {
      if (!mq.matches) { setFlowH(null); return }
      try {
        const doc = frame.contentDocument
        const win = frame.contentWindow
        if (!doc || !win || !doc.body) return
        doc.documentElement.style.overflow = 'hidden'
        // Ignoră containerele cât viewport-ul iframe-ului (altfel înălțimea se hrănește singură și crește la infinit)
        const vh = win.innerHeight
        let bottom = 0
        doc.body.querySelectorAll('*').forEach(el => {
          const r = (el as HTMLElement).getBoundingClientRect()
          if (r.height <= 0 || r.height >= vh - 2) return
          const b = r.bottom + win.scrollY
          if (b > bottom) bottom = b
        })
        const stageH = frame.parentElement?.clientHeight ?? 0
        const h = Math.min(6000, Math.ceil(Math.max(bottom, stageH)))
        setFlowH(prev => (prev !== null && Math.abs(prev - h) <= 2 ? prev : h))
      } catch { setFlowH(null) }
    }
    const attach = () => {
      measure()
      try {
        const body = frame.contentDocument?.body
        if (body && typeof ResizeObserver !== 'undefined') { ro?.disconnect(); ro = new ResizeObserver(measure); ro.observe(body) }
      } catch { /* ignorăm */ }
    }
    frame.addEventListener('load', attach)
    attach()
    const timer = setInterval(measure, 1000)   // conținut care apare ulterior (text scris, casete deschise)
    mq.addEventListener('change', measure)
    return () => { frame.removeEventListener('load', attach); ro?.disconnect(); clearInterval(timer); mq.removeEventListener('change', measure) }
  }, [unlocked, frameSrc])

  if (unlocked === null) return <main className={s.wrap} />
  if (!unlocked) {
    return (
      <main className={s.wrap}>
        <div className={s.bar}>
          <Link href="/">← English in Colours</Link>
          <MasaSwitch />
        </div>
        <div className={sw.lockMsg}>
          <div aria-hidden="true">🔒</div>
          <div>M2 se deschide cu codul 5 din intro</div>
        </div>
      </main>
    )
  }

  return (
    <main className={s.wrap} onScroll={onScroll}>
      <div className={s.top}>
        <div className={s.bar}>
          <Link href="/">← English in Colours</Link>
          <MasaSwitch />
        </div>
        <div ref={dockRef} className={`${s.dock} ${layer ? s.dockOpenWrap : ''}`}
          style={layer ? undefined : { height: `${grow * BARS_H}px` }} aria-hidden={!layer && grow < 0.9}>
          <div className={layer ? s.dockOpen : s.dockIn}>
            {layer === 'v'
              ? <div className={s.dockBox}><VowelPalette fill onPress={press} /></div>
              : <button type="button" className={s.dockBar} style={{ background: STRIPES }}
                  onClick={() => setLayer('v')} aria-label="Vocale și consoane" />}
            {layer
              ? <div className={s.dockBox}><ConsonantPalette fill onPress={press} /></div>
              : <button type="button" className={s.dockBar} style={{ background: '#000' }}
                  onClick={() => setLayer('c')} aria-label="Consoane" />}
            {layer && <button type="button" className={s.dockClose} onClick={() => setLayer(null)} aria-label="Strânge">▲</button>}
          </div>
        </div>
      </div>
      {/* Împinge conținutul în jos cât se întinde caseta deschisă */}
      <div className={s.spacer} style={{ height: `${extra}px` }} aria-hidden="true" />
      {/* Telefon: paleta nativă de vocale (cu sunet) deasupra iframe-ului */}
      <div className={s.palette}>
        <VowelPalette fill onPress={press} />
      </div>
      {/* Calculator: vocale în stânga, consoane în dreapta */}
      <div className={s.paletteSide}><VowelPalette side onPress={press} /></div>
      <div className={s.paletteSideR}><ConsonantPalette side onPress={press} /></div>
      <div
        className={`${s.stage} ${flowH ? s.flow : ''}`}
        style={{ ...(flowH ? { '--fh': `${flowH}px` } : null), ...(crop ? { '--crop': `${crop}px` } : null), ...(cropD ? { '--crop-d': `${cropD}px` } : null) } as React.CSSProperties}
      >
        <iframe
          ref={frameRef}
          className={s.frame}
          src={frameSrc}
          title="Masa de lucru EiC"
          allow="clipboard-read; clipboard-write; autoplay"
        />
      </div>
      {showText && (
        <div className={s.textDock}>
          <textarea
            className={s.textDockArea}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={ready ? 'Text (legat de eic-self)' : 'Text (puntea eic-self nu e activă)'}
            aria-label="Text legat de eic-self"
          />
        </div>
      )}
    </main>
  )
}
