import type { Metadata } from 'next'
import Masa4Gate from './Masa4Gate'

export const metadata: Metadata = {
  title: 'EiC · Masa 4',
  description: 'Masa de lucru EiC nativă — scrie sau lipește text și vezi-l colorat.',
}

export default function Masa4Page() {
  return <Masa4Gate />
}
