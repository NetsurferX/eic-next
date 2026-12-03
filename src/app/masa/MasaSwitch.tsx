'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import s from './MasaSwitch.module.css'

// Codul 5 din intro (/learn) setează acest semnal
export function useMasaUnlocked(): boolean | null {
  const [u, setU] = useState<boolean | null>(null)
  useEffect(() => {
    try { setU(localStorage.getItem('eic-unlock-all') === '1') } catch { setU(false) }
  }, [])
  return u
}

const ITEMS = [
  { href: '/masa/1', label: 'Masa 1', locked: false },
  { href: '/masa/2', label: 'Masa 2', locked: true },
  { href: '/masa/3', label: 'Masa 3', locked: true },
  { href: '/masa/4', label: 'Masa 4', locked: true },
]

// Patru butoane (Masa 1 / 2 / 3 / 4), puse în bara de sus în locul „Masa de lucru” și „Deschide separat”.
// Masa 2, 3 și 4 sunt blocate până se introduce codul 5 în intro.
export default function MasaSwitch() {
  const path = usePathname()
  const unlocked = useMasaUnlocked()
  return (
    <nav className={s.switch} aria-label="Alege masa">
      {ITEMS.map(i => {
        const lock = i.locked && !unlocked
        const cls = `${s.btn} ${path === i.href ? s.on : ''} ${lock ? s.locked : ''}`
        return lock ? (
          <span key={i.href} className={cls} aria-disabled="true" title="Se deblochează cu codul 5 din intro">
            🔒 {i.label}
          </span>
        ) : (
          <Link key={i.href} href={i.href} className={cls}>{i.label}</Link>
        )
      })}
    </nav>
  )
}
