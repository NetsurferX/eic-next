import type { Metadata } from 'next'
import MasaGate from './MasaGate'

export const metadata: Metadata = {
  title: 'EiC · Masa 3',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

export default function Masa3Page() {
  return <MasaGate />
}
