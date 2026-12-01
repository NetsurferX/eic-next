import type { Metadata } from 'next'
import MasaGate from './MasaGate'

export const metadata: Metadata = {
  title: 'EiC · Masa de lucru',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

export default function MasaPage() {
  return <MasaGate />
}
