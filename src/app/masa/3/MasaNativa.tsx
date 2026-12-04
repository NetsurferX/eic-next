'use client'

import VowelPalette from '@/components/VowelPalette'
import ConsonantPalette from '@/components/ConsonantPalette'
import { useEffect, useRef, useState } from 'react'
import WordRenderer from '@/components/WordRenderer'
import ExportInBar from '@/components/ExportInBar'
import { useColorizer } from '@/lib/useColorizer'
import type { RenderNode } from '@/lib/renderNode'
import s from './masa3.module.css'

// Masa de lucru NATIVĂ (cu motorul EiC local): editor cu text colorat
// (useColorizer + WordRenderer). Afișată în MasaGate când e aleasă „Masa nouă”.
const TEXT_KEY = 'eic-masa-text'

// Transcrierea IPA a unui cuvânt, din sunetele nodurilor (s = forma de afișare a sunetului)
function ipaOf(nodes: RenderNode[]): string {
  return '/' + nodes.map(n => n.s ?? '').join('') + '/'
}

export default function MasaNativa() {
  const [layer, setLayer] = useState<'v' | 'c' | null>(null)
  // Editorul: text în casetă (Edit), culorile se văd direct; butoanele de jos: EIC / Show IPA
  const { tokens, onInput } = useColorizer()
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<'eic' | 'ipa'>('eic')
  const [empty, setEmpty] = useState(true)
  const handleInput = (v: string) => {
    setEmpty(v.length === 0)
    onInput(v)
    try { localStorage.setItem(TEXT_KEY, v) } catch {}
  }
  // Textul de lucru se păstrează între vizite
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TEXT_KEY)
      if (saved && taRef.current) { taRef.current.value = saved; setEmpty(false); onInput(saved) }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rendered = tokens.map((tok, i) => {
    if (tok.isWhitespace) return <span key={i}>{tok.raw}</span>
    if (tok.isPunct) return <span key={i} className="eic-punct">{tok.raw}</span>
    if (!tok.nodes) return <span key={i} className="eic-plain">{tok.raw}</span>
    if (mode === 'ipa') return <span key={i} className={s.ipaWord}>{ipaOf(tok.nodes)}</span>
    return <span key={i}><WordRenderer nodes={tok.nodes} wordStr={tok.raw} /></span>
  })

  // Stratul se închide singur după 10 secunde (timerul repornește la fiecare deschidere)
  useEffect(() => {
    if (!layer) return
    const id = setTimeout(() => setLayer(null), 10000)
    return () => clearTimeout(id)
  }, [layer])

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
      <div className={s.paletteSide}>
        <VowelPalette side />
      </div>
      <div className={s.paletteSideR}>
        <ConsonantPalette side />
      </div>
      <div className={s.stage}>
        <div className={s.box} onClick={() => mode === 'eic' && taRef.current?.focus()}>
          <div className={s.boxInner}>
            <div className={s.hl} aria-hidden={mode === 'eic'}>
              {empty ? <span className={s.ph}>Enter text</span> : rendered}
            </div>
            <textarea
              ref={taRef}
              className={s.ta}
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
        <div className={s.actions} role="group" aria-label="Mod afișare">
          <button type="button" className={`${s.act} ${mode === 'eic' ? s.actOn : ''}`} aria-pressed={mode === 'eic'} onClick={() => setMode('eic')}>
            EIC
          </button>
          <button type="button" className={`${s.act} ${mode === 'ipa' ? s.actOn : ''}`} aria-pressed={mode === 'ipa'} onClick={() => setMode('ipa')}>
            Show IPA
          </button>
          <ExportInBar tokens={tokens} mode={mode} />
        </div>
      </div>
    </>
  )
}
