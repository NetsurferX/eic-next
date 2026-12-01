'use client'

// Butonul de sunet din colțul paginii: deschide un mic panou cu comutator
// pornit/oprit și volum. Setările se aplică imediat peste tot (vezi lib/audio.ts).
import { useEffect, useRef, useState } from 'react'
import { setAudioSettings, useAudioSettings } from '@/lib/audio'
import { playPreview } from '@/lib/sound'
import s from './SoundToggle.module.css'

export default function SoundToggle() {
  const { enabled, volume } = useAudioSettings()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  // Închide panoul la click în afară sau la Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggleEnabled() {
    const next = !enabled
    setAudioSettings({ enabled: next })
    if (!next && typeof window !== 'undefined') window.speechSynthesis?.cancel()
  }

  const level = !enabled || volume === 0 ? 'off' : volume < 0.5 ? 'low' : 'high'

  return (
    <div className={s.root} ref={root}>
      {open && (
        <div className={s.panel} role="group" aria-label="Setări de sunet">
          <label className={s.row}>
            <span>Sunet</span>
            <input
              type="checkbox"
              role="switch"
              checked={enabled}
              onChange={toggleEnabled}
              className={s.switch}
            />
          </label>
          <label className={s.row}>
            <span>Volum</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              disabled={!enabled}
              aria-valuetext={`${Math.round(volume * 100)}%`}
              onChange={e => setAudioSettings({ volume: Number(e.target.value) / 100 })}
              onPointerUp={() => playPreview()}
              onKeyUp={() => playPreview()}
              className={s.range}
            />
          </label>
        </div>
      )}
      <button
        type="button"
        className={s.btn}
        aria-expanded={open}
        aria-label={enabled ? 'Setări de sunet (pornit)' : 'Setări de sunet (oprit)'}
        onClick={() => setOpen(o => !o)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
          {level === 'off' && <path d="m16 9 6 6m0-6-6 6" />}
          {level === 'low' && <path d="M15.5 9.5a4 4 0 0 1 0 5" />}
          {level === 'high' && <><path d="M15.5 9.5a4 4 0 0 1 0 5" /><path d="M18.5 6.5a8 8 0 0 1 0 11" /></>}
        </svg>
      </button>
    </div>
  )
}
