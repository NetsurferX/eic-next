'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import VowelPalette from '@/components/masa2/VowelPalette'
import ConsonantPalette from '@/components/masa2/ConsonantPalette'
import FoxCoachCard, { foxCardWillShow, HelpQButton } from '@/components/masa2/FoxCoachCard'
import { useEicBridge } from '@/lib/eicBridge'
import ExportMenu from '@/components/ExportMenu'
import { useColorizer } from '@/lib/useColorizer'
import MasaSwitch from '../MasaSwitch'
import sw from '../MasaSwitch.module.css'
import s from './masa1.module.css'

// Masa 1 = varianta de la 12:31 (azi): paletele native de vocale/consoane + iframe-ul eic-self 2×.
// eic-self e servit same-origin prin proxy (src/app/self) cu puntea injectată — fără acces la repo-ul eic-self.
// /masa/1?direct=1 → iframe direct către eic-self.vercel.app (fără punte).
const MASA_URL = '/self/en'
const MASA_URL_DIRECT = 'https://eic-self.vercel.app/en'

const STRIPES = (() => {
  const cols = ['#008E40', '#EE5B00', '#CC0000', '#FF70B8', '#7030A0', '#00A2E0', '#000000']
  return `linear-gradient(90deg, ${cols.map((c, i) => `${c} ${(i * 100) / cols.length}% ${((i + 1) * 100) / cols.length}%`).join(', ')})`
})()

export default function Masa1() {
  // Calibrare telefon: /masa/1?crop=450 ; calculator: /masa/1?cropd=380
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
    if (q.get('text') === '1') setShowText(true)             // /masa/1?text=1 → casetă de text nativă (legată de eic-self)
    if (q.get('sound') === 'native') setNativeSound(true)   // /masa/1?sound=native → mereu sunetul nativ
  }, [])

  const frameRef = useRef<HTMLIFrameElement>(null)

  // Telefon: pe măsură ce casetele cu sunete intră sub meniu, din meniu cresc două bare (culoare + neagră).
  // Apăsarea unei bare derulează înapoi: neagră → doar consoanele; colorată → vocalele și consoanele.
  const BAR_H = 48          // bara colorată: 8 + 40
  const BARS_H = 104        // ambele bare: 8 + 40 + 8 + 40 + 8
  const [dockH, setDockH] = useState(0)
  // Bare strânse (complet formate): după 3 s forma albă cu săgeți negre pulsânde din centru dispare și apar săgețile albe fixe din dreapta
  const [settled, setSettled] = useState(false)
  const barsFull = dockH >= BARS_H * 0.9
  useEffect(() => {
    if (!barsFull) { setSettled(false); return }
    const id = setTimeout(() => setSettled(true), 3000)
    return () => clearTimeout(id)
  }, [barsFull])
  const wrapRef = useRef<HTMLElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [endPad, setEndPad] = useState(0)                                   // spațiu sub conținut: derularea se oprește cu caseta de text imediat sub bare
  const endPadRef = useRef(0)
  const [consBtn, setConsBtn] = useState<{ left: number; top: number } | null>(null)   // butonul negru din colțul casetei cu consoane (în iframe)

  // s1 = derulare la care caseta cu vocale e complet sub meniu, iar sub bara colorată se vede caseta cu consoane
  // (începutul zonei iframe-ului = începutul casetei cu consoane); s2 = capătul derulării (barele complete).
  const marks = () => {
    const w = wrapRef.current, st = stageRef.current, tp = topRef.current
    if (!w || !st || !tp) return null
    const menuH = tp.getBoundingClientRect().height
    const stageTop = st.getBoundingClientRect().top - w.getBoundingClientRect().top + w.scrollTop
    const s1 = Math.max(1, stageTop - menuH - BAR_H)
    const s2 = Math.max(s1 + 1, w.scrollHeight - w.clientHeight - 2)   // capătul derulării: barele complete
    return { s1, s2 }
  }
  const onScroll = (e: React.UIEvent<HTMLElement>) => {
    const m = marks()
    if (!m) return
    const sc = e.currentTarget.scrollTop
    // întâi crește bara colorată (0 → s1), apoi cea neagră (s1 → s2)
    const h = sc <= m.s1 ? BAR_H * (sc / m.s1) : BAR_H + (BARS_H - BAR_H) * Math.min(1, (sc - m.s1) / (m.s2 - m.s1))
    setDockH(prev => (Math.abs(prev - h) < 1 ? prev : h))
  }
  // Apăsare pe bară = derulare înapoi: neagra → doar consoanele (sub bara colorată), colorata → ambele casete (sus)
  const scrollBack = (which: 'v' | 'c') => {
    const w = wrapRef.current, m = marks()
    if (!w || !m) return
    w.scrollTo({ top: which === 'c' ? m.s1 : 0, behavior: 'smooth' })
  }
  // Butoanele din colțul casetelor: derulare în sus care ascunde caseta — multicolor (vocale) → doar vocalele; negru (consoane) → ambele
  const scrollUp = (which: 'v' | 'c') => {
    const w = wrapRef.current, m = marks()
    if (!w || !m) return
    w.scrollTo({ top: which === 'v' ? m.s1 : m.s2 + 2, behavior: 'smooth' })
  }

  // La fiecare revenire pe M1 casetele cu sunete se strâng (instant): la intrare pe pagină (venit de pe altă masă, din EiC,
  // din Play, de pe alt site), după ecran stins / altă aplicație / alt tab (visibilitychange) și la revenirea din bfcache (pageshow).
  // Cât timp cardul cu vulpea e pe ecran (primele deschideri), la intrare strângerea o face cardul, lent.
  // Se oprește dacă utilizatorul atinge ecranul sau focusează caseta de text.
  const cardAtMount = useRef<boolean | null>(null)
  if (cardAtMount.current === null && typeof window !== 'undefined') cardAtMount.current = foxCardWillShow()
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 719px)')
    const w0 = wrapRef.current
    let timer: ReturnType<typeof setInterval> | null = null
    const stop = () => { if (timer) { clearInterval(timer); timer = null } }
    const collapse = () => {
      const w = wrapRef.current, m = marks()
      if (!w || !m || w.scrollHeight - w.clientHeight < 40) return
      w.scrollTo({ top: m.s2 + 2, behavior: 'auto' })
    }
    const start = () => {
      if (!mq.matches) return
      stop()
      let tries = 0
      collapse()
      timer = setInterval(() => {   // iframe-ul își măsoară înălțimea după încărcare: reaplicăm câteva secunde
        if (++tries > 20 || document.activeElement === frameRef.current) { stop(); return }
        collapse()
      }, 200)
    }
    const onVis = () => { if (document.visibilityState === 'visible') start() }
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) start() }
    if (!cardAtMount.current) start()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pageshow', onShow)
    w0?.addEventListener('touchstart', stop, { passive: true })
    w0?.addEventListener('wheel', stop, { passive: true })
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pageshow', onShow)
      w0?.removeEventListener('touchstart', stop)
      w0?.removeEventListener('wheel', stop)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // După paste pe telefon: casetele cu vocale și consoane se ascund instant (derulare fără animație), ca butoanele
  // (Edit Mode / EIC) de sub ele să fie la îndemână. A doua trecere, după retragerea tastaturii, corectează poziția.
  const hideBoxesNow = () => {
    const go = () => { const w = wrapRef.current, m = marks(); if (w && m) w.scrollTo({ top: m.s2 + 2, behavior: 'auto' }) }
    go()
    setTimeout(go, 250)
  }

  // După card (animație terminată sau Skip): ca la apăsarea butonului negru cu săgeată (scrollUp('c') —
  // ascunde casetele cu vocale și consoane), dar lent: 4 secunde, cu pornire și oprire line.
  const scrollHideSlow = () => {
    const w = wrapRef.current
    if (!w) return
    const from = w.scrollTop, dur = 4000, t0 = performance.now()
    const step = (now: number) => {
      const m = marks()
      if (!m) return
      const k = Math.min(1, (now - t0) / dur)
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      w.scrollTop = from + (m.s2 + 2 - from) * e
      if (k < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  const { press, text, setText, ready } = useEicBridge(frameRef, { forceNativeSound: nativeSound, enabled: true })
  // Export (PDF / Word): tokenii textului din masă, colorați cu motorul nativ
  const { tokens: exportTokens, onInput: exportInput } = useColorizer()
  useEffect(() => { exportInput(text) }, [text])   // eslint-disable-line react-hooks/exhaustive-deps

  // Telefon: vocalele și iframe-ul derulează împreună pe sub meniul fix. Iframe-ul (same-origin prin /self) își
  // pierde derularea internă și primește înălțimea conținutului; dacă nu se poate măsura, rămâne ca înainte.
  const [flowH, setFlowH] = useState<number | null>(null)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || frameSrc !== MASA_URL) return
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

        // — poziții din iframe: caseta de text și caseta cu consoane —
        const w = wrapRef.current, st = stageRef.current, tp = topRef.current
        if (w && st && tp) {
          const off = frame.offsetTop                       // top-ul iframe-ului în stage (negativ: crop)
          const stageTop = st.getBoundingClientRect().top - w.getBoundingClientRect().top + w.scrollTop
          // caseta de text = cea mai mare textarea / contenteditable (ca în punte)
          const found: { el: HTMLElement | null; area: number } = { el: null, area: -1 }
          doc.querySelectorAll('textarea, [contenteditable=""], [contenteditable="true"]').forEach(el => {
            const r = (el as HTMLElement).getBoundingClientRect()
            if (r.width * r.height > found.area) { found.el = el as HTMLElement; found.area = r.width * r.height }
          })
          if (found.el) {
            const textTop = stageTop + found.el.getBoundingClientRect().top + win.scrollY + off
            const wantMax = textTop - tp.getBoundingClientRect().height - BARS_H - 20 + w.clientHeight   // înălțimea conținutului pt. oprirea dorită
            const natural = w.scrollHeight - endPadRef.current
            const pad = Math.max(0, Math.ceil(wantMax - natural))
            if (Math.abs(pad - endPadRef.current) > 2) { endPadRef.current = pad; setEndPad(pad) }
          }
          // caseta cu consoane = cel mai apropiat strămoș comun cu chenar al butoanelor ƈ și x̊
          const norm = (x: string) => x.normalize('NFC').replace(/[\u200B-\u200D\uFEFF\s]+/g, '').replace(/\/[^/]*\/$/, '')
          const find = (sym: string) => Array.from(doc.querySelectorAll<HTMLElement>('button, [role="button"]')).find((b: HTMLElement) => norm(b.textContent || '') === sym)
          const b1 = find('ƈ'), b2 = find('x\u030A')
          if (b1 && b2) {
            let box: HTMLElement | null = b1
            while (box && !box.contains(b2)) box = box.parentElement
            for (let i = 0, el = box; el && i < 3; i++, el = el.parentElement) {
              const cs = win.getComputedStyle(el)
              if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderTopLeftRadius) > 8) { box = el; break }
            }
            if (box) {
              const r = box.getBoundingClientRect()
              const S = (st.clientWidth - 112) / 7           // mărimea butonului complet al vocalei „a”
              const left = Math.round(r.right - 15 - S), top = Math.round(r.bottom + win.scrollY + off - 15 - S)
              setConsBtn(prev => (prev && Math.abs(prev.left - left) < 2 && Math.abs(prev.top - top) < 2 ? prev : { left, top }))
            }
          }
        }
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
  }, [frameSrc])

  // Telefon: după lipirea (paste) a mai mult de un caracter, tastatura se retrage imediat (blur pe câmpul activ).
  // Caseta de text e în iframe (same-origin prin /self), deci ascultăm lipirea pe documentul lui; se reatașează la fiecare încărcare.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || frameSrc !== MASA_URL) return
    const mq = window.matchMedia('(max-width: 719px)')
    let doc: Document | null = null
    const onPaste = (e: ClipboardEvent) => {
      if (!mq.matches) return
      const txt = e.clipboardData?.getData('text') ?? ''
      if (txt.length < 2) return
      const target = e.target as HTMLElement | null
      // după ce lipirea s-a aplicat în câmp, scoate focusul → tastatura dispare
      setTimeout(() => {
        try { target?.blur?.(); (doc?.activeElement as HTMLElement | null)?.blur?.() } catch { /* ignorăm */ }
        hideBoxesNow()
      }, 0)
    }
    const attach = () => {
      try {
        doc?.removeEventListener('paste', onPaste, true)
        doc = frame.contentDocument
        doc?.addEventListener('paste', onPaste, true)
      } catch { /* ignorăm */ }
    }
    frame.addEventListener('load', attach)
    attach()
    return () => { frame.removeEventListener('load', attach); try { doc?.removeEventListener('paste', onPaste, true) } catch { /* ignorăm */ } }
  }, [frameSrc])

  return (
    <main ref={wrapRef} className={s.wrap} onScroll={onScroll}>
      <FoxCoachCard onDone={scrollHideSlow} />
      <div ref={topRef} className={s.top}>
        <div className={s.bar}>
          <Link href="/">← English in Colours</Link>
          <MasaSwitch />
        </div>
        <div className={s.dock} style={{ height: `${dockH}px` }} aria-hidden={dockH < BARS_H * 0.9}>
          <div className={s.dockIn}>
            <HelpQButton className={s.helpQ} />
            <div className={s.exportQ}><ExportMenu tokens={exportTokens} inline floating /></div>
            <button type="button" className={s.dockBar} style={{ background: STRIPES }}
              onClick={() => scrollBack('v')} aria-label="Vocale și consoane">
              <span className={s.centerShape} data-hide={settled} aria-hidden="true">
                <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l7 7 7-7M4 11l7 7 7-7" /></svg>
              </span>
              <span className={s.arrowsR} data-show={settled} aria-hidden="true">
                <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l7 7 7-7M4 11l7 7 7-7" /></svg>
              </span>
            </button>
            <button type="button" className={s.dockBar} style={{ background: '#000' }}
              onClick={() => scrollBack('c')} aria-label="Consoane">
              <span className={s.centerShape} data-hide={settled} aria-hidden="true">
                <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l7 7 7-7M4 11l7 7 7-7" /></svg>
              </span>
              <span className={s.arrowsR} data-show={settled} aria-hidden="true">
                <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l7 7 7-7M4 11l7 7 7-7" /></svg>
              </span>
            </button>
          </div>
        </div>
      </div>
      {/* Telefon: paleta nativă de vocale (cu sunet) deasupra iframe-ului */}
      <div className={s.palette}>
        <VowelPalette fill onPress={press} />
        <button type="button" className={s.cornerBtn} style={{ background: STRIPES }} onClick={() => scrollUp('v')} aria-label="Ascunde vocalele">
          <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 15l7-7 7 7" /></svg>
        </button>
      </div>
      {/* Calculator: vocale în stânga, consoane în dreapta */}
      <div className={s.paletteSide}><VowelPalette side onPress={press} /></div>
      <div className={s.paletteSideR}><ConsonantPalette side onPress={press} /></div>
      <div
        ref={stageRef}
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
        {consBtn && (
          <button type="button" className={`${s.cornerBtn} ${s.cornerBtnStage}`} style={{ background: '#000', left: consBtn.left, top: consBtn.top }}
            onClick={() => scrollUp('c')} aria-label="Ascunde vocalele și consoanele">
            <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 15l7-7 7 7" /></svg>
          </button>
        )}
      </div>
      <div className={s.endPad} style={{ height: `${endPad}px` }} aria-hidden="true" />
      {showText && (
        <div className={s.textDock}>
          <textarea
            className={s.textDockArea}
            value={text}
            onChange={e => setText(e.target.value)}
            onPaste={e => { if (e.clipboardData.getData('text').length > 1 && window.matchMedia('(max-width: 719px)').matches) { const el = e.currentTarget; setTimeout(() => { el.blur(); hideBoxesNow() }, 0) } }}
            placeholder={ready ? 'Text (legat de eic-self)' : 'Text (puntea eic-self nu e activă)'}
            aria-label="Text legat de eic-self"
          />
        </div>
      )}
    </main>
  )
}
