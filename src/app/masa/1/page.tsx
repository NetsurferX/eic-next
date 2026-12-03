import type { Metadata } from 'next'
import Link from 'next/link'
import s from './masa1.module.css'
import MasaSwitch from '../MasaSwitch'

export const metadata: Metadata = {
  title: 'EiC · Masa 1',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

// Soluție TEMPORARĂ: masa de lucru e încă în aplicația originală (eic-self).
// O încadrăm aici ca să existe ruta /masa în meniul site-ului. Înlocuim iframe-ul
// cu o versiune nativă (useColorizer + WordRenderer) când e gata.
const MASA_URL = 'https://eic-self.vercel.app/en'

export default function Masa1Page() {
  return (
    <main className={s.wrap}>
      <div className={s.bar}>
        <Link href="/">← English in Colours</Link>
        <span className={s.brand}>Masa de lucru</span>
        <a href={MASA_URL} target="_blank" rel="noopener noreferrer">
          Deschide separat ↗
        </a>
      </div>
      <div className={s.stage}>
        <iframe
          className={s.frame}
          src={MASA_URL}
          title="Masa de lucru EiC"
          allow="clipboard-read; clipboard-write; autoplay"
        />
      </div>
      <MasaSwitch />
    </main>
  )
}
