'use client'

import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEffect, useRef, useState } from 'react'
import WordRenderer from '@/components/WordRenderer'
import ExportInBar from '@/components/ExportInBar'
import { useColorizer } from '@/lib/useColorizer'
import s from './masa4.module.css'

// Masa 4: motorul EiC local (useColorizer + WordRenderer), același text salvat ca la Masa 3.
// Comutatorul „Edit Mode ⇄ Preview EIC”: în Edit scrii textul simplu, în Preview îl vezi colorat.
const TEXT_KEY = 'eic-masa-text'

export default function Masa4() {
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  const [preview, setPreview] = useState(true)
  const [empty, setEmpty] = useState(true)
  const { tokens, onInput } = useColorizer()
  const taRef = useRef<HTMLTextAreaElement>(null)

  const handleInput = (v: string) => {
    setEmpty(v.length === 0)
    onInput(v)
    try { localStorage.setItem(TEXT_KEY, v) } catch {}
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TEXT_KEY)
      if (saved && taRef.current) { taRef.current.value = saved; setEmpty(false); onInput(saved) }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Stratul de pe telefon se închide singur după 10 secunde
  useEffect(() => {
    if (!layer) return
    const id = setTimeout(() => setLayer(null), 10000)
    return () => clearTimeout(id)
  }, [layer])

  const rendered = tokens.map((tok, i) => {
    if (tok.isWhitespace) return <span key={i}>{tok.raw}</span>
    if (tok.isPunct) return <span key={i} className="eic-punct">{tok.raw}</span>
    if (!tok.nodes) return <span key={i} className="eic-plain">{tok.raw}</span>
    return <span key={i}><WordRenderer nodes={tok.nodes} wordStr={tok.raw} /></span>
  })

  const toggle = (next: boolean) => {
    setPreview(next)
    if (!next) setTimeout(() => taRef.current?.focus(), 0)
  }

  return (
    <>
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
      <div className={s.paletteSide}><div className={s.shrink}><VowelPalette side /></div></div>
      <div className={s.paletteSideR}><div className={s.shrink}><ConsonantPalette side /></div></div>
      <div className={s.stage}>
        <div className={s.box} onClick={() => !preview && taRef.current?.focus()}>
          <div className={s.boxInner}>
            {preview && (
              <div className={s.hl}>
                {empty ? <span className={s.ph}>Enter text</span> : rendered}
              </div>
            )}
            <textarea
              ref={taRef}
              className={s.ta}
              hidden={preview}
              onChange={e => handleInput(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              placeholder="Enter text"
              aria-label="Enter text"
            />
          </div>
        </div>
        <div className={s.toggleRow} role="group" aria-label="Mod">
          <button type="button" className={`${s.tLabel} ${!preview ? s.tOn : ''}`} onClick={() => toggle(false)}>Edit Mode</button>
          <button
            type="button"
            role="switch"
            aria-checked={preview}
            aria-label="Edit Mode / Preview EIC"
            className={`${s.sw} ${preview ? s.swOn : ''}`}
            onClick={() => toggle(!preview)}
          >
            <span className={s.knob} />
          </button>
          <button type="button" className={`${s.tLabel} ${preview ? s.tOn : ''}`} onClick={() => toggle(true)}>Preview EIC</button>
          <ExportInBar tokens={tokens} />
        </div>
      </div>
    </>
  )
}
