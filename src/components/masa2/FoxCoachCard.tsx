'use client'

import { useEffect, useState } from 'react'

// Card la intrarea într-o sesiune nouă pe M1 (acces nou pe site: încărcare completă a paginii): vulpea îl învață pe
// utilizator să folosească instrumentul EI (Instant English). Se arată o singură dată pe sesiune; trecerile între mese
// și revenirile (ecran stins, alt site) nu îl mai arată — marcajul e în memoria paginii și dispare la o încărcare nouă.
// Buton „Skip” în dreapta sus; fără Skip dispare singur după 5 secunde.
// Animația propriu-zisă urmează să fie făcută (deocamdată doar textul-placeholder).
const AUTO_HIDE_MS = 5000
let shownThisSession = false

// Adevărat dacă cardul va apărea la această deschidere.
export function foxCardWillShow(): boolean {
  return !shownThisSession
}

export default function FoxCoachCard({ onDone }: { onDone?: () => void }) {
  const [visible, setVisible] = useState(false)

  const finish = () => { shownThisSession = true; setVisible(false); onDone?.() }

  useEffect(() => {
    if (shownThisSession) return
    setVisible(true)
    const t = setTimeout(finish, AUTO_HIDE_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Vulpea te învață EI"
      style={{
        position: 'fixed', left: '50%', top: '30%', transform: 'translateX(-50%)',
        zIndex: 50, width: 'min(88vw, 360px)', padding: '28px 20px 20px',
        background: '#fff', color: '#222', borderRadius: 16,
        boxShadow: '0 8px 32px rgba(0,0,0,.25)', border: '1px solid #ddd',
        textAlign: 'center', fontSize: 16, lineHeight: 1.4,
      }}
    >
      <button
        type="button"
        onClick={finish}
        aria-label="Skip"
        style={{
          position: 'absolute', top: 8, right: 10, border: 'none', background: 'transparent',
          font: 'inherit', fontSize: 14, fontWeight: 600, color: '#666', cursor: 'pointer', padding: 4,
        }}
      >
        Skip
      </button>
      Mică animație în care vulpea îl învață pe utilizator să folosească instrumentul EI (Instant English).
      <div style={{ marginTop: 10, fontSize: 13, color: '#888' }}>Urmează să fie făcută.</div>
    </div>
  )
}
