// Punte între stratul nativ de pe Masa 2 și butoanele din iframe-ul eic-self.
// Iframe-ul e pe alt domeniu, deci nu îi putem atinge DOM-ul direct: trimitem un mesaj cu
// IDENTITATEA butonului (id stabil, ex. "schwa", "c-hook"), nu cu poziția lui. Scriptul
// public/eic-self-bridge.js (încărcat în eic-self) găsește butonul și îl apasă.
//
// Contract (vezi docs/eic-self-bridge.md):
//   eic-next → eic-self : { source:'eic-next', type:'hello' }                       (cere „ready")
//                         { source:'eic-next', type:'press', id, symbol, reqId }
//   eic-self → eic-next : { source:'eic-self', type:'ready' }
//                         { source:'eic-self', type:'pressed', reqId, ok }
//
// Fără scriptul din eic-self nu se întâmplă nimic: puntea rămâne „neactivă", iar paletele
// native își cântă singure, ca înainte.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export const EIC_SELF_ORIGIN = 'https://eic-self.vercel.app'
const REPLY_TIMEOUT_MS = 600

type Pending = (ok: boolean) => void

export function useEicBridge(frameRef: RefObject<HTMLIFrameElement | null>, opts?: { forceNativeSound?: boolean; enabled?: boolean }) {
  const [ready, setReady] = useState(false)
  const pending = useRef(new Map<number, Pending>())
  const seq = useRef(0)
  const readyRef = useRef(false)
  const forceNative = !!opts?.forceNativeSound
  const enabled = opts?.enabled ?? true       // iframe-ul există în DOM doar când masa e deblocată

  useEffect(() => {
    const frame = frameRef.current
    if (!enabled || !frame) return
    const hello = () => {
      try { frame?.contentWindow?.postMessage({ source: 'eic-next', type: 'hello' }, EIC_SELF_ORIGIN) } catch { /* ignorăm */ }
    }
    function onMessage(e: MessageEvent) {
      if (e.origin !== EIC_SELF_ORIGIN || e.source !== frame?.contentWindow) return
      const d = e.data
      if (!d || d.source !== 'eic-self') return
      if (d.type === 'ready') { readyRef.current = true; setReady(true) }
      else if (d.type === 'pressed') {
        const done = pending.current.get(d.reqId)
        if (done) { pending.current.delete(d.reqId); done(!!d.ok) }
      }
    }
    window.addEventListener('message', onMessage)
    frame?.addEventListener('load', hello)   // iframe reîncărcat → o nouă strângere de mână
    hello()
    return () => {
      window.removeEventListener('message', onMessage)
      frame?.removeEventListener('load', hello)
    }
  }, [frameRef, enabled])

  // true = butonul din eic-self a fost apăsat (el se ocupă de sunet);
  // false = puntea nu e activă / butonul nu există → paleta nativă cântă singură.
  const press = useCallback((id: string, symbol: string): Promise<boolean> => {
    const win = frameRef.current?.contentWindow
    if (!win || !readyRef.current) return Promise.resolve(false)
    const reqId = ++seq.current
    return new Promise<boolean>(resolve => {
      const timer = setTimeout(() => { pending.current.delete(reqId); resolve(false) }, REPLY_TIMEOUT_MS)
      pending.current.set(reqId, ok => { clearTimeout(timer); resolve(ok && !forceNative) })
      try { win.postMessage({ source: 'eic-next', type: 'press', id, symbol, reqId }, EIC_SELF_ORIGIN) }
      catch { clearTimeout(timer); pending.current.delete(reqId); resolve(false) }
    })
  }, [frameRef, forceNative])

  return { ready, press }
}
