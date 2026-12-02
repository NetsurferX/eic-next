'use client'

// Rechinul din Bulele Peștilor (nivelul 3): imagine decupată, deformată în timp real pe canvas.
// Corpul e tăiat în fâșii verticale; fiecare fâșie se mișcă pe verticală după o undă care
// pornește din cap (aproape fix) și crește spre coadă, ca la un rechin real (înot „carangiform”).
// Capul se înclină ușor înaintea cozii (fază întârziată), iar coada bate cu amplitudinea cea mai mare.
//
//  mode = 'swim'  → înot calm (apropiere)
//  mode = 'laugh' → stă pe loc și râde: corpul tremură din cap, coada bate scurt, nu înaintează
//  mode = 'dash'  → fugă: bătăi rapide și ample (plecarea)

import { useEffect, useRef } from 'react'

export type SharkMode = 'swim' | 'laugh' | 'dash'

export const SHARK_ASPECT = 498 / 900   // înălțime / lățime a imaginii public/game/shark.png

const STRIPS = 56   // numărul de fâșii (mai multe = undă mai fină)

const PARAMS: Record<SharkMode, { freq: number; amp: number; wave: number; head: number }> = {
  // freq: bătăi/s · amp: amplitudinea cozii (fracție din înălțime) · wave: lungimea undei (fracție din lățime) · head: tremur cap
  swim:  { freq: 1.35, amp: 0.085, wave: 1.25, head: 0.004 },
  laugh: { freq: 5.5,  amp: 0.035, wave: 0.9,  head: 0.022 },
  dash:  { freq: 2.6,  amp: 0.12,  wave: 1.1,  head: 0.006 },
}

let imgPromise: Promise<HTMLImageElement> | null = null
function loadShark(): Promise<HTMLImageElement> {
  if (!imgPromise) {
    imgPromise = new Promise((res, rej) => {
      const im = new Image()
      im.onload = () => res(im)
      im.onerror = rej
      im.src = '/game/shark.png'
    })
  }
  return imgPromise
}

export function SharkSwimmer({ width = 150, mode = 'swim' }: { width?: number; mode?: SharkMode }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const modeRef = useRef<SharkMode>(mode)
  modeRef.current = mode
  const height = Math.round(width * SHARK_ASPECT)
  // loc pentru ondulație în sus/jos: canvasul e mai înalt decât rechinul
  const pad = Math.round(height * 0.22)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round((height + pad * 2) * dpr)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    let raf = 0
    let alive = true
    let img: HTMLImageElement | null = null
    // parametri curenți, interpolați lin la schimbarea modului (fără salturi)
    const cur = { ...PARAMS[modeRef.current] }
    let phase = 0
    let last = performance.now()

    const draw = () => {
      if (!img) return
      const W = width, H = height
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H + pad * 2)
      const sw = img.width / STRIPS
      const dw = W / STRIPS
      for (let i = 0; i < STRIPS; i++) {
        // u: 0 la bot (stânga), 1 la vârful cozii (dreapta)
        const u = (i + 0.5) / STRIPS
        // anvelopa: ~0 la cap, crește spre coadă (pătrat → mijlocul abia se mișcă, coada mult)
        const env = 0.06 + 0.94 * Math.pow(u, 2.2)
        const wave = Math.sin(phase - u * (Math.PI * 2) / cur.wave)
        // tremurul capului: undă scurtă, doar în prima treime
        const headShake = Math.sin(phase * 1.7 + 1.3) * cur.head * Math.max(0, 1 - u * 3)
        const dy = (wave * cur.amp * env + headShake) * H
        // „pitch”: înclinarea locală a fâșiei după panta undei → coada nu se rupe, curge
        const slope = Math.cos(phase - u * (Math.PI * 2) / cur.wave) * cur.amp * env * (Math.PI * 2 / cur.wave) / (W / H)
        ctx.save()
        ctx.translate(i * dw + dw / 2, pad + H / 2 + dy)
        ctx.rotate(Math.atan(slope) * 0.5)
        // fâșia se desenează ușor mai lată (+0,6 px) ca să nu apară fisuri între fâșii
        ctx.drawImage(img, i * sw, 0, sw + 1, img.height, -dw / 2 - 0.3, -H / 2, dw + 0.6, H)
        ctx.restore()
      }
    }

    const tick = (now: number) => {
      if (!alive) return
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const tgt = PARAMS[modeRef.current]
      const k = 1 - Math.exp(-dt * 6)
      cur.freq += (tgt.freq - cur.freq) * k
      cur.amp += (tgt.amp - cur.amp) * k
      cur.wave += (tgt.wave - cur.wave) * k
      cur.head += (tgt.head - cur.head) * k
      phase += dt * cur.freq * Math.PI * 2
      draw()
      raf = requestAnimationFrame(tick)
    }

    loadShark().then(im => {
      if (!alive) return
      img = im
      if (reduce) { draw(); return }   // mișcare redusă: doar imaginea statică
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }).catch(() => { /* fără imagine: nu desenăm nimic */ })

    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [width, height, pad])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ width, height: height + pad * 2, display: 'block', marginTop: -pad }}
    />
  )
}
