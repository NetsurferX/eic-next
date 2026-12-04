'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEicBridge } from '@/lib/eicBridge'
import { describeDoc, findByText, mirrorInto, textLen } from '@/lib/selfMirror'
import MasaSwitch from '../MasaSwitch'
import s from '../3/masa3.module.css'
import f from './masa5.module.css'

// M5 = designul M3 (bară, palete, casetă, EIC / Show IPA), dar MOTORUL e eic-self: rulează ascuns (/self, same-origin),
// primește textul scris aici prin punte, iar rezultatul lui colorat e copiat în caseta M3. Nu se vede nimic din eic-self.
// /masa/5?debug=1 → arată eic-self; ?out=<selector css> → zona de rezultat aleasă manual; ?sound=native.
const TEXT_KEY = 'eic-masa-text'
const SELF_URL = '/self/en'
const PROBE = '7391 4826 5107'   // cifre: EiC nu le schimbă, deci zona de rezultat se recunoaște după text exact
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

export default function Masa5() {
  const engineRef = useRef<HTMLIFrameElement>(null)
  const mirrorRef = useRef<HTMLIFrameElement>(null)
  const hlRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const outRef = useRef<HTMLElement | null>(null)
  const outSel = useRef<string | null>(null)
  const [debug, setDebug] = useState(false)
  const [nativeSound, setNativeSound] = useState(false)
  const [mirrorLoaded, setMirrorLoaded] = useState(false)
  const [status, setStatus] = useState<'wait' | 'ok' | 'fail'>('wait')
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  const [mode, setMode] = useState<'eic' | 'ipa'>('eic')
  const [empty, setEmpty] = useState(true)
  const [height, setHeight] = useState<number | null>(null)
  const [mirrorHasText, setMirrorHasText] = useState(false)
  const [diag, setDiag] = useState('')
  const [copied, setCopied] = useState(false)
  const copyDiag = async (txt: string) => {
    try { await navigator.clipboard.writeText(txt) }
    catch {
      const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select()
      try { document.execCommand('copy') } catch { /* ignorăm */ }
      ta.remove()
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('debug') === '1') setDebug(true)
    if (q.get('sound') === 'native') setNativeSound(true)
    outSel.current = q.get('out')
  }, [])

  const { press, setText, ready } = useEicBridge(engineRef, { forceNativeSound: nativeSound })
  const readyRef = useRef(false)
  useEffect(() => { readyRef.current = ready }, [ready])

  // Copiază zona de rezultat din eic-self în caseta M3
  const sync = useCallback(() => {
    const out = outRef.current
    const mdoc = mirrorRef.current?.contentDocument
    const host = hlRef.current
    if (!out || !out.isConnected || !mdoc || !host) return
    const cs = getComputedStyle(host)
    const h = mirrorInto(mdoc, out, {
      fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontFamily: cs.fontFamily,
      letterSpacing: cs.letterSpacing, fontWeight: cs.fontWeight,
    })
    setHeight(h)
    // Oglinda e bună doar dacă are cam cât text a scris omul (altfel ar fi o casetă greșită) — altfel rămâne textul simplu
    const typed = textLen(taRef.current?.value)
    setMirrorHasText(typed > 0 && textLen(mdoc.body.textContent) >= typed * 0.5 && textLen(mdoc.body.textContent) <= typed * 4)
  }, [])

  // Trimite textul în eic-self: Edit Mode → text → Preview EIC (butoanele lipsă sunt ignorate), apoi copiază rezultatul
  const running = useRef(false)
  const queued = useRef<string | null>(null)
  const pushText = useCallback(async (v: string) => {
    if (running.current) { queued.current = v; return }
    running.current = true
    try {
      await press('', 'Edit Mode')
      setText(v)
      await sleep(120)
      await press('', 'Preview EIC')
      await sleep(180)
      sync()
    } finally {
      running.current = false
      const q = queued.current
      queued.current = null
      if (q !== null) void pushText(q)
    }
  }, [press, setText, sync])

  // Pornire: când puntea răspunde, trimitem cifre de probă și găsim zona de rezultat după text exact
  useEffect(() => {
    if (!ready || !mirrorLoaded) return
    let cancelled = false
    ;(async () => {
      const doc = engineRef.current?.contentDocument
      let el: HTMLElement | null = null
      const log: string[] = [`punte activă: da · motor încărcat: ${doc?.body ? 'da' : 'NU (document inaccesibil)'}`]
      if (doc?.body) {
        if (outSel.current) el = doc.querySelector<HTMLElement>(outSel.current)
        for (let i = 0; i < 3 && !el && !cancelled; i++) {
          const a = await press('', 'Edit Mode')
          setText(PROBE)
          await sleep(150)
          const b = await press('', 'Preview EIC')
          await sleep(500 + i * 400)
          el = findByText(doc, PROBE)
          log.push(`încercarea ${i + 1}: buton „Edit Mode” apăsat=${a} · „Preview EIC” apăsat=${b} · rezultat găsit=${!!el}`)
        }
        if (!el) log.push('', describeDoc(doc))
      }
      if (!el) setDiag(log.join('\n'))
      if (cancelled) return
      outRef.current = el
      let saved = ''
      try { saved = localStorage.getItem(TEXT_KEY) ?? '' } catch { /* ignorăm */ }
      if (taRef.current) taRef.current.value = saved
      setEmpty(saved.length === 0)
      setStatus(el ? 'ok' : 'fail')
      if (el) void pushText(saved)
    })()
    return () => { cancelled = true }
  }, [ready, mirrorLoaded, press, setText, pushText])

  // Dacă puntea nu răspunde în 8 s, rămâne caseta simplă (textul se vede) și apare un raport despre ce a încărcat motorul
  useEffect(() => {
    const id = setTimeout(() => {
      if (readyRef.current) return
      let info = 'punte activă: NU (eic-self nu a răspuns în 8 secunde)\n'
      try {
        const doc = engineRef.current?.contentDocument
        if (!doc?.body) info += 'motor: document inaccesibil sau încă gol\n'
        else {
          info += `motor: url=${doc.location.pathname} titlu=${JSON.stringify(doc.title)} scripturi=${doc.scripts.length}\n`
          info += `script punte injectat: ${doc.querySelector('script[src*="eic-self-bridge"]') ? 'da' : 'NU'}\n`
          info += `text vizibil în pagină: ${JSON.stringify((doc.body.innerText || doc.body.textContent || '').trim().slice(0, 300))}\n\n`
          info += describeDoc(doc)
        }
      } catch (e) { info += `eroare la citirea motorului: ${String(e)}\n` }
      setDiag(info)
      setStatus(st => (st === 'wait' ? 'fail' : st))
    }, 8000)
    return () => clearTimeout(id)
  }, [])

  // Oglindirea urmărește orice schimbare în zona de rezultat
  useEffect(() => {
    if (status !== 'ok') return
    const out = outRef.current
    if (!out) return
    let t: ReturnType<typeof setTimeout> | null = null
    const run = () => { if (t) clearTimeout(t); t = setTimeout(sync, 40) }
    const mo = new MutationObserver(run)
    mo.observe(out, { childList: true, subtree: true, characterData: true, attributes: true })
    run()
    window.addEventListener('resize', run)
    return () => { mo.disconnect(); if (t) clearTimeout(t); window.removeEventListener('resize', run) }
  }, [status, sync, mode])

  // Textul din textarea e transparent DOAR cât timp oglinda eic-self chiar desenează ceva; altfel se vede textul simplu
  const mirrorOn = status === 'ok' && mirrorHasText && mode === 'eic'

  const handleInput = (v: string) => {
    setEmpty(v.length === 0)
    try { localStorage.setItem(TEXT_KEY, v) } catch { /* ignorăm */ }
    if (status === 'ok') void pushText(v)
    else setText(v)
  }

  // EIC / Show IPA: apasă butonul cu același nume din eic-self, apoi caută din nou zona de rezultat
  const changeMode = async (m: 'eic' | 'ipa') => {
    setMode(m)
    await press('', m === 'eic' ? 'Preview EIC' : 'Show IPA')
    await sleep(250)
    sync()
  }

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
        <div className={s.box} onClick={() => mode === 'eic' && taRef.current?.focus()}>
          <div className={s.boxInner}>
            <div className={s.hl} ref={hlRef} aria-hidden={mode === 'eic'}>
              {empty && <span className={s.ph}>Enter text</span>}
              <iframe
                ref={mirrorRef}
                className={f.mirror}
                title="Text colorat"
                tabIndex={-1}
                aria-hidden="true"
                srcDoc="<!doctype html><html><head></head><body></body></html>"
                onLoad={() => setMirrorLoaded(true)}
                style={{ height: empty || !mirrorOn ? 0 : (height ?? 0) }}
              />
            </div>
            <textarea
              ref={taRef}
              className={`${s.ta} ${mirrorOn ? '' : f.taVisible}`}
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
              {status === 'fail' && (
          <div className={f.note}>
            Nu am găsit zona de text din eic-self. Copiază raportul de mai jos și trimite-l (sau deschide /masa/5?debug=1).
            <textarea className={f.diag} readOnly value={diag} onClick={e => e.currentTarget.select()} />
          </div>
        )}
        <div className={s.actions} role="group" aria-label="Mod afișare">
          <button type="button" className={`${s.act} ${mode === 'eic' ? s.actOn : ''}`} aria-pressed={mode === 'eic'} onClick={() => void changeMode('eic')}>
            EIC
          </button>
          <button type="button" className={`${s.act} ${mode === 'ipa' ? s.actOn : ''}`} aria-pressed={mode === 'ipa'} onClick={() => void changeMode('ipa')}>
            Show IPA
          </button>
        </div>
      </div>
      {/* Motorul: eic-self ascuns (doar pentru calcul), same-origin prin proxy */}
      <iframe
        ref={engineRef}
        className={`${f.engine} ${debug ? f.debug : ''}`}
        src={SELF_URL}
        title="Motor eic-self"
        tabIndex={-1}
        aria-hidden={debug ? undefined : true}
        allow="clipboard-read; clipboard-write; autoplay"
      />
    </main>
  )
}
