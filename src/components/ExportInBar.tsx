'use client'

import { useEffect, useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import ExportMenu from './ExportMenu'

// Slotul din bara de sus (în MasaGate / Masa4Gate, lângă „Go to EiC”).
export const EXPORT_SLOT_ID = 'masa-export-slot'

// Randează butonul Export în slot, dar rămâne în componenta care ține textul (are acces la tokens).
export default function ExportInBar(props: Omit<ComponentProps<typeof ExportMenu>, 'inline'>) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById(EXPORT_SLOT_ID)) }, [])
  return slot ? createPortal(<ExportMenu {...props} inline />, slot) : null
}
