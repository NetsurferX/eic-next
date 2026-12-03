'use client'

// Rechinul din Bulele Peștilor (nivelul 3): două straturi decupate din desenul trimis —
// capul/corpul (shark-base.png) și falca de jos (shark-jaw.png), care se învârte în balama
// la colțul gurii. Gura se deschide, se închide cu pocnet și râde; corpul se unduiește
// (fâșii verticale deformate de o undă care crește spre coadă); după înghițire, o cocoașă
// coboară pe burtă.
//
//  swim   → înot calm, gura ușor întredeschisă, respirând
//  attack → gura larg căscată (în ultima parte a apropierii)
//  chomp  → pocnește falca (se închide brusc), înghite: cocoașa coboară spre coadă
//  laugh  → stă pe loc și râde: falca tresaltă „ha-ha-ha”, corpul tremură
//  dash   → fuge: bătăi ample și rapide, gura închisă

import { useEffect, useRef } from 'react'

export type SharkMode = 'swim' | 'attack' | 'chomp' | 'laugh' | 'dash'

export const SHARK_ASPECT = 498 / 900                   // înălțime / lățime
export const SHARK_MOUTH = { x: 240 / 900, y: 309 / 498 }   // centrul gurii, ca fracții din lățime / înălțime

const STRIPS = 80
const HINGE = { x: 345, y: 245 }   // colțul gurii, în pixelii imaginii (900×498)
const JAW_OPEN = 9, JAW_CLOSED = -14   // grade; + = mai deschis (față de desenul original)

const PARAMS: Record<SharkMode, { freq: number; amp: number; wave: number; head: number }> = {
  swim:   { freq: 1.35, amp: 0.085, wave: 1.25, head: 0.004 },
  attack: { freq: 2.0,  amp: 0.07,  wave: 1.2,  head: 0.004 },
  chomp:  { freq: 1.6,  amp: 0.05,  wave: 1.1,  head: 0.015 },
  laugh:  { freq: 5.5,  amp: 0.035, wave: 0.9,  head: 0.022 },
  dash:   { freq: 2.6,  amp: 0.12,  wave: 1.1,  head: 0.006 },
}

let imgsPromise: Promise<[HTMLImageElement, HTMLImageElement]> | null = null
function load(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src })
}
function loadShark() {
  if (!imgsPromise) imgsPromise = Promise.all([load('/game/shark-base.png'), load('/game/shark-jaw.png')])
  return imgsPromise
}

export function SharkSwimmer({ width = 150, mode = 'swim' }: { width?: number; mode?: SharkMode }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const modeRef = useRef<SharkMode>(mode)
  const modeSince = useRef(performance.now())
  if (modeRef.current !== mode) { modeRef.current = mode; modeSince.current = performance.now() }
  const height = Math.round(width * SHARK_ASPECT)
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

    // pânza de lucru: capul compus (interior + falcă + corp), apoi deformat pe fâșii
    const work = document.createElement('canvas')
    work.width = 900; work.height = 498
    const wctx = work.getContext('2d')!

    let raf = 0, alive = true
    let base: HTMLImageElement | null = null, jawImg: HTMLImageElement | null = null
    const cur = { ...PARAMS[modeRef.current] }
    let phase = 0, jaw = 0, jawVel = 0, last = performance.now()

    const jawTarget = (m: SharkMode, t: number, ph: number) => {
      switch (m) {
        case 'attack': return JAW_OPEN + 1.5 * Math.sin(ph * 2)
        case 'chomp':  return t < 0.16 ? JAW_CLOSED : t < 0.5 ? JAW_CLOSED + (t - 0.16) / 0.34 * 12 : 2   // pocnet, apoi se destinde
        case 'laugh':  return 1 + 7 * Math.sin(ph * 1.5)    // ha-ha-ha
        case 'dash':   return -6
        default:       return 2 + 2.5 * Math.sin(ph * 0.5) // înot: respiră
      }
    }

    const compose = () => {
      if (!base || !jawImg) return
      wctx.clearRect(0, 0, 900, 498)
      // interiorul gurii (se vede când falca coboară)
      const g = wctx.createLinearGradient(0, 250, 0, 430)
      g.addColorStop(0, '#c4121f'); g.addColorStop(1, '#7a0a18')
      wctx.fillStyle = g
      wctx.beginPath()
      wctx.moveTo(156, 300); wctx.quadraticCurveTo(250, 250, 346, 246)
      wctx.lineTo(350, 360); wctx.quadraticCurveTo(300, 440, 200, 440); wctx.quadraticCurveTo(130, 420, 140, 380)
      wctx.closePath(); wctx.fill()
      // falca, în balama (în canvas, + = sens orar = se închide)
      wctx.save()
      wctx.translate(HINGE.x, HINGE.y)
      wctx.rotate((-jaw * Math.PI) / 180)
      wctx.drawImage(jawImg, -HINGE.x, -HINGE.y)
      wctx.restore()
      wctx.drawImage(base, 0, 0)
    }

    const draw = (lumpU: number) => {
      compose()
      const W = width, H = height
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H + pad * 2)
      const sw = 900 / STRIPS, dw = W / STRIPS
      for (let i = 0; i < STRIPS; i++) {
        const u = (i + 0.5) / STRIPS
        const env = 0.06 + 0.94 * Math.pow(u, 2.2)
        const arg = phase - (u * Math.PI * 2) / cur.wave
        const headShake = Math.sin(phase * 1.7 + 1.3) * cur.head * Math.max(0, 1 - u * 3)
        const dy = (Math.sin(arg) * cur.amp * env + headShake) * H
        const slope = (Math.cos(arg) * cur.amp * env * ((Math.PI * 2) / cur.wave)) / (W / H)
        // cocoașa de înghițire: burta se umflă local
        const lump = lumpU >= 0 ? 1 + 0.1 * Math.exp(-Math.pow((u - lumpU) / 0.15, 2)) : 1
        ctx.save()
        ctx.translate(i * dw + dw / 2, pad + H / 2 + dy)
        ctx.rotate(Math.atan(slope) * 0.5)
        ctx.drawImage(work, i * sw, 0, sw + 1, 498, -dw / 2 - 0.3, -H / 2, dw + 0.6, H * lump)
        ctx.restore()
      }
    }

    const tick = (now: number) => {
      if (!alive) return
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const m = modeRef.current
      const t = (now - modeSince.current) / 1000
      const tgt = PARAMS[m]
      const k = 1 - Math.exp(-dt * 6)
      cur.freq += (tgt.freq - cur.freq) * k; cur.amp += (tgt.amp - cur.amp) * k
      cur.wave += (tgt.wave - cur.wave) * k; cur.head += (tgt.head - cur.head) * k
      phase += dt * cur.freq * Math.PI * 2
      // falca: arc amortizat (pocnetul e rapid, căscatul — ușor elastic)
      const target = jawTarget(m, t, phase)
      const stiff = m === 'chomp' && t < 0.2 ? 900 : m === 'laugh' ? 500 : 260
      jawVel += (target - jaw) * stiff * dt
      jawVel *= Math.exp(-dt * (m === 'chomp' && t < 0.2 ? 18 : 16))
      jaw += jawVel * dt
      jaw = Math.max(JAW_CLOSED - 2, Math.min(JAW_OPEN + 3, jaw))
      const lumpU = m === 'chomp' && t > 0.18 ? 0.12 + Math.min((t - 0.18) / 0.9, 1) * 0.6 : -1
      draw(lumpU)
      raf = requestAnimationFrame(tick)
    }

    loadShark().then(([b, j]) => {
      if (!alive) return
      base = b; jawImg = j
      if (reduce) { draw(-1); return }
      last = performance.now()
      raf = requestAnimationFrame(tick)
    }).catch(() => {})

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
