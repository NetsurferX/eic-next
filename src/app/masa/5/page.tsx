import type { Metadata } from 'next'
import Masa5 from './Masa5'

export const metadata: Metadata = {
  title: 'EiC · M5',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

export default function Masa5Page() {
  return <Masa5 />
}
