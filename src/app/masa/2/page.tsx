import type { Metadata } from 'next'
import Masa2 from './Masa2'

export const metadata: Metadata = {
  title: 'EiC · Masa 2',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

export default function Masa2Page() {
  return <Masa2 />
}
