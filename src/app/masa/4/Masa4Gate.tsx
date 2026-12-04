'use client'

import Link from 'next/link'
import MasaSwitch, { useMasaUnlocked } from '../MasaSwitch'
import sw from '../MasaSwitch.module.css'
import Masa4 from './Masa4'
import { EXPORT_SLOT_ID } from '@/components/ExportInBar'
import s from './masa4.module.css'

// Masa 4 = masa nativă (fără iframe), cu casetele mai joase și comutatorul Edit Mode / Preview EIC
// mereu vizibil. Blocată până la codul 5 din intro, ca Masa 2 și 3.
export default function Masa4Gate() {
  const unlocked = useMasaUnlocked()
  if (unlocked === null) return <main className={s.wrap} />
  return (
    <main className={s.wrap}>
      <div className={s.bar}>
        <div className={s.left}>
          <Link href="/learn" className={s.learn}>
            <span className={s.learnDesk}>Learn</span>
            <span className={s.learnPhone}>← Go to EiC</span>
          </Link>
          <span id={EXPORT_SLOT_ID} style={{ display: 'contents' }} />
        </div>
        <MasaSwitch />
      </div>
      {unlocked ? (
        <Masa4 />
      ) : (
        <div className={`${sw.lockMsg} ${s.lock}`}>
          <div aria-hidden="true">🔒</div>
          <div>Masa 4 se deschide cu codul 5 din intro</div>
        </div>
      )}
    </main>
  )
}
