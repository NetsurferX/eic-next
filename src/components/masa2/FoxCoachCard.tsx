'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

// Card cu instrucțiuni la prima intrare pe M1 din sesiune. Titlul e un semn al întrebării „?”.
// După 5 secunde cardul „zboară” 2 secunde și devine butonul „?” din stânga barei multicolore.
// Apăsat, butonul redeschide instrucțiunile, cu un X roșu mare în colțul dreapta sus pentru închidere.
// Starea e în memoria paginii (nimic nu se salvează local).
const AUTO_HIDE_MS = 5000
const FLY_MS = 2000
export const HELP_BTN_ID = 'eic-help-btn'

const EXPORT_ICON = (
  <span aria-label="Export" style={{
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', verticalAlign: 'middle',
    width: 32, height: 32, marginLeft: 6, borderRadius: 999, border: '2px solid #3f3f46', background: '#fff',
    color: '#3f3f46', boxShadow: '0 2px 0 #3f3f46', fontSize: 17, lineHeight: 1, fontWeight: 700,
  }}>⬇</span>
)
const INSTRUCTIONS: React.ReactNode[] = [
  <>Apăsați în caseta de text pentru a scrie sau a lipi text pe: <b>Enter text</b></>,
  <>Apăsați pe <b>Edit mode</b> pentru a coloriza textul</>,
  'Derulați cu degetul sus-jos sau apăsați pe săgeți pentru a vedea sau a ascunde sunetele',
  <>Puteți exporta în Word sau PDF din meniul principal apăsând: {EXPORT_ICON}</>,
]

let shownThisSession = false
let manualOpen = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

// Adevărat dacă cardul va apărea automat la această deschidere.
export function foxCardWillShow(): boolean {
  return !shownThisSession
}

// Butonul „?” — se pune în stânga barei multicolore; apare după ce cardul a aterizat.
export function HelpQButton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const landed = useSyncExternalStore(subscribe, () => shownThisSession, () => false)
  const open = useSyncExternalStore(subscribe, () => manualOpen, () => false)
  return (
    <button
      id={HELP_BTN_ID}
      type="button"
      className={className}
      aria-label="Instrucțiuni"
      onClick={() => { manualOpen = true; emit() }}
      style={{
        ...style,
        visibility: landed && !open ? 'visible' : 'hidden',
        background: '#fff', color: '#333', border: '2px solid #333', borderRadius: '50%',
        fontWeight: 800, fontSize: 20, lineHeight: 1, padding: 0, cursor: 'pointer',
      }}
    >
      ?
    </button>
  )
}

export default function FoxCoachCard({ onDone }: { onDone?: () => void }) {
  const manual = useSyncExternalStore(subscribe, () => manualOpen, () => false)
  const [auto, setAuto] = useState(false)
  const [fly, setFly] = useState<{ dx: number; dy: number; s: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const busy = useRef(false)

  const land = () => { shownThisSession = true; manualOpen = false; setAuto(false); setFly(null); busy.current = false; emit() }

  const close = () => {
    if (busy.current) return
    busy.current = true
    onDone?.()
    const card = ref.current
    const target = document.getElementById(HELP_BTN_ID)
    if (!card || !target || !target.offsetParent) { land(); return }  // fără țintă vizibilă (ex. calculator): doar se închide
    const c = card.getBoundingClientRect(), t = target.getBoundingClientRect()
    setFly({
      dx: t.left + t.width / 2 - (c.left + c.width / 2),
      dy: t.top + t.height / 2 - (c.top + c.height / 2),
      s: Math.max(0.05, t.width / c.width),
    })
    setTimeout(land, FLY_MS)
  }
  const closeManual = () => { manualOpen = false; emit() }

  useEffect(() => {
    if (shownThisSession) return
    setAuto(true)
    const t = setTimeout(close, AUTO_HIDE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!auto && !manual) return null

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Instrucțiuni"
      style={{
        position: 'fixed', left: '50%', top: '22%', marginLeft: 'calc(min(88vw, 360px) / -2)',
        zIndex: 50, width: 'min(88vw, 360px)', boxSizing: 'border-box', padding: '16px 20px 20px',
        background: '#fff', color: '#222', borderRadius: 16,
        boxShadow: '0 8px 32px rgba(0,0,0,.25)', border: '1px solid #ddd',
        fontSize: 16, lineHeight: 1.4,
        transform: fly ? `translate(${fly.dx}px, ${fly.dy}px) scale(${fly.s})` : 'none',
        opacity: fly ? 0.2 : 1,
        transition: fly ? `transform ${FLY_MS}ms ease-in-out, opacity ${FLY_MS}ms ease-in` : 'none',
        pointerEvents: fly ? 'none' : 'auto',
      }}
    >
      <button
        type="button"
        onClick={auto ? close : closeManual}
        aria-label="Închide"
        style={{
          position: 'absolute', top: 6, right: 8, width: 44, height: 44, border: 'none', background: 'transparent',
          color: '#e11', fontSize: 40, fontWeight: 800, lineHeight: 1, cursor: 'pointer', padding: 0,
        }}
      >
        ✕
      </button>
      <div style={{ textAlign: 'center', fontSize: 52, fontWeight: 800, lineHeight: 1, marginBottom: 10 }}>?</div>
      <ol style={{ margin: 0, paddingLeft: 22 }}>
        {INSTRUCTIONS.map((t, i) => <li key={i} style={{ marginBottom: 6 }}>{t}</li>)}
      </ol>
    </div>
  )
}
