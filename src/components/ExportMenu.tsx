'use client'

import { useEffect, useRef, useState } from 'react'
import WordRenderer from '@/components/WordRenderer'
import type { TextToken } from '@/lib/useColorizer'
import { exportDocx, exportPdf, ipaOf, type ExportMode } from '@/lib/exportDoc'
import s from './ExportMenu.module.css'

interface Props {
  tokens: TextToken[]
  mode?: ExportMode      // 'eic' (colorat) sau 'ipa' — exportul urmează ce vede utilizatorul
  inline?: boolean       // true = în bara de sus, lângă „Go to EiC” (flux normal, meniul se deschide în jos)
  floating?: boolean     // true = meniul „fixed” (nu e tăiat de un părinte cu overflow: hidden)
}

// Buton „Export” pentru masa de lucru: PDF (aspect identic cu masa) sau Word (.docx, text colorat editabil).
// Se așază într-un părinte cu position: relative (ancorat la dreapta, centrat vertical).
export default function ExportMenu({ tokens, mode = 'eic', inline = false, floating = false }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<null | 'pdf' | 'docx'>(null)
  const [err, setErr] = useState('')
  const [capturing, setCapturing] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const holderRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  const hasText = tokens.some(t => t.isWord)

  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  useEffect(() => {
    if (!err) return
    const id = setTimeout(() => setErr(''), 6000)
    return () => clearTimeout(id)
  }, [err])

  const doDocx = async () => {
    setOpen(false); setErr(''); setBusy('docx')
    try { await exportDocx(tokens, mode) } catch (e) { console.error(e); setErr('Nu s-a putut crea fișierul Word.') }
    setBusy(null)
  }

  const doPdf = async () => {
    setOpen(false); setErr(''); setBusy('pdf')
    setCapturing(true)
    try {
      // așteptăm randarea ascunsă (două cadre)
      await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      if (!holderRef.current || !innerRef.current) throw new Error('capture node missing')
      await exportPdf(holderRef.current, innerRef.current)
    } catch (e) { console.error(e); setErr('Nu s-a putut crea PDF-ul.') }
    setCapturing(false)
    setBusy(null)
  }

  const rendered = tokens.map((tok, i) => {
    if (tok.isWhitespace) return <span key={i}>{tok.raw}</span>
    if (tok.isPunct) return <span key={i} className="eic-punct">{tok.raw}</span>
    if (!tok.nodes) return <span key={i} className="eic-plain">{tok.raw}</span>
    if (mode === 'ipa') return <span key={i} className={s.ipaWord}>{ipaOf(tok.nodes)}</span>
    return <span key={i}><WordRenderer nodes={tok.nodes} wordStr={tok.raw} /></span>
  })

  return (
    <div className={`${s.root} ${inline ? s.inline : ''} ${floating ? s.floating : ''}`} ref={rootRef}>
      <button
        type="button"
        className={s.btn}
        disabled={!hasText || busy !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Export"
        title={hasText ? 'Salvează textul ca PDF sau Word' : 'Scrie mai întâi un text'}
        onClick={() => setOpen(o => !o)}
      >
        <span className={s.ico} aria-hidden="true">{busy ? '…' : '⬇'}</span>
        <span className={s.label}>{busy ? 'Se creează…' : 'Export'}</span>
      </button>
      {open && (
        <div className={s.menu} role="menu">
          <button type="button" role="menuitem" className={s.item} onClick={doPdf}>
            <span aria-hidden="true">📄</span>
            <span>PDF<small>aspect identic cu masa</small></span>
          </button>
          <button type="button" role="menuitem" className={s.item} onClick={doDocx}>
            <span aria-hidden="true">📝</span>
            <span>Word (.docx)<small>text colorat, editabil</small></span>
          </button>
        </div>
      )}
      {err && <div className={s.err} role="alert">{err}</div>}
      {capturing && (
        <div className={s.capWrap} aria-hidden="true">
          <div ref={holderRef} className={s.holder}>
            <div ref={innerRef} className={s.inner}>{rendered}</div>
          </div>
        </div>
      )}
    </div>
  )
}
