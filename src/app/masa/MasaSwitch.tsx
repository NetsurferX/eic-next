'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import s from './MasaSwitch.module.css'

const ITEMS = [
  { href: '/masa/1', label: 'Masa 1' },
  { href: '/masa/2', label: 'Masa 2' },
  { href: '/masa/noua', label: 'Masa nouă' },
]

// Trei butoane pentru cele trei mese (fișiere separate: masa/1, masa/2, masa/noua)
export default function MasaSwitch() {
  const path = usePathname()
  return (
    <nav className={s.switch} aria-label="Alege masa">
      {ITEMS.map(i => (
        <Link key={i.href} href={i.href} className={`${s.btn} ${path === i.href ? s.on : ''}`}>
          {i.label}
        </Link>
      ))}
    </nav>
  )
}
