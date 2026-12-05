import type { Metadata } from 'next'
import Masa1 from './Masa1'

export const metadata: Metadata = {
  title: 'EiC · M1',
  description: 'Masa de lucru EiC — scrie sau lipește text și vezi-l colorat.',
}

export default function Masa1Page() {
  return <Masa1 />
}
