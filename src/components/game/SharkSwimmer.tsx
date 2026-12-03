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
//  intro  → sosește „cool”, cu gura ÎNCHISĂ (buze desenate peste gură) și o ușoară înclinare relaxată;
//           apoi: face cu ochiul (pleoapă) → zâmbește → își țintește privirea spre pește → își
//           îndreaptă trupul (îl îndreaptă și își umflă puțin pieptul). Jocul trece apoi pe „attack”.
//  pat    → după înghițire: privirea revine, gura rămâne închisă și mulțumită, poza „cool”; aripioara
//           (copie decupată a celei din desen) coboară de 3 ori pe burtă, iar burta se bate ușor.

import { useEffect, useRef } from 'react'

export type SharkMode = 'swim' | 'attack' | 'chomp' | 'laugh' | 'dash' | 'intro' | 'pat'

export const SHARK_ASPECT = 498 / 900                   // înălțime / lățime
export const SHARK_MOUTH = { x: 240 / 900, y: 309 / 498 }   // centrul gurii, ca fracții din lățime / înălțime

const STRIPS = 80
const HINGE = { x: 345, y: 245 }   // colțul gurii, în pixelii imaginii (900×498)
const JAW_OPEN = 9, JAW_CLOSED = -14   // grade; + = mai deschis (față de desenul original)

// Ochiul (în pixelii imaginii): centrul, raza inelului negru, raza albului, pupila implicită și țintită spre pește
const EYE = { x: 287, y: 155, ring: 54, white: 45, pupil: 28, p0: { x: 303, y: 160 }, p1: { x: 279, y: 172 } }
const SKIN = '#4a8fc6', CREAM = '#fffaec', INK = '#231f20'
// Aripioara pectorală: contur (pixeli imagine) și rădăcina în jurul căreia se mișcă
const FIN_ROOT = { x: 505, y: 332 }
const FIN_PATH: [number, number][] = [[470, 340], [500, 324], [540, 315], [580, 315], [600, 318], [640, 345], [665, 385], [683, 411], [660, 421], [600, 428], [540, 426], [500, 410], [470, 376], [462, 352]]
const LEAN = 0.06   // înclinarea relaxată „cool” (radiani)

const ease = (t: number, a: number, b: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x) }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

type Fx = { smile: number; gaze: number; rot: number; ampMul: number; puff: number }
// ținte pe moduri (netezite în timp real); lid / aripioară / burtă sunt direct pe cronologie
function fxTarget(m: SharkMode, t: number): Fx {
  switch (m) {
    case 'intro': {
      const st = ease(t, 1.8, 2.25)
      return {
        smile: 0.12 + 0.88 * ease(t, 1.05, 1.35),
        gaze: ease(t, 1.45, 1.75),
        rot: LEAN * (1 - st) - 0.02 * Math.sin(Math.PI * st),
        ampMul: lerp(0.7, 0.12, st),
        puff: 1 + 0.035 * Math.sin(Math.PI * st),
      }
    }
    case 'attack': case 'chomp': return { smile: 1, gaze: 1, rot: 0, ampMul: 0.5, puff: 1 }
    case 'pat': return { smile: 0.75, gaze: t < 0.3 ? 1 : 0, rot: t > 0.2 ? LEAN : 0, ampMul: 0.45, puff: 1 }
    default: return { smile: 0.2, gaze: 0, rot: 0, ampMul: 1, puff: 1 }
  }
}
// clipitul: coboară repede, ține, urcă ceva mai lent (naturală)
function lidAt(m: SharkMode, t: number) {
  if (m !== 'intro') return 0
  return ease(t, 0.9, 1.0) * (1 - ease(t, 1.2, 1.34))
}
// pipăitul burții: 3 coborâri ale aripioarei, începând de la 0,6 s
function patAt(m: SharkMode, t: number) {
  if (m !== 'pat') return 0
  const ph = (t - 0.6) * 2.0
  return ph < 0 || ph > 3 ? 0 : 0.5 - 0.5 * Math.cos(ph * Math.PI * 2)
}

const PARAMS: Record<SharkMode, { freq: number; amp: number; wave: number; head: number }> = {
  swim:   { freq: 1.35, amp: 0.085, wave: 1.25, head: 0.004 },
  attack: { freq: 2.0,  amp: 0.07,  wave: 1.2,  head: 0.004 },
  chomp:  { freq: 1.6,  amp: 0.05,  wave: 1.1,  head: 0.015 },
  laugh:  { freq: 5.5,  amp: 0.035, wave: 0.9,  head: 0.022 },
  dash:   { freq: 2.6,  amp: 0.12,  wave: 1.1,  head: 0.006 },
  intro:  { freq: 1.0,  amp: 0.075, wave: 1.25, head: 0.002 },
  pat:    { freq: 0.9,  amp: 0.04,  wave: 1.2,  head: 0.004 },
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
    const fx: Fx = { ...fxTarget(modeRef.current, 0) }
    let lid = 0, finPat = 0

    const jawTarget = (m: SharkMode, t: number, ph: number) => {
      switch (m) {
        case 'attack': return JAW_OPEN + 1.5 * Math.sin(ph * 2)
        case 'chomp':  return t < 0.16 ? JAW_CLOSED : t < 0.5 ? JAW_CLOSED + (t - 0.16) / 0.34 * 12 : 2   // pocnet, apoi se destinde
        case 'laugh':  return 1 + 7 * Math.sin(ph * 1.5)    // ha-ha-ha
        case 'dash':   return JAW_CLOSED
        case 'intro': case 'pat': return JAW_CLOSED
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

      // aripioara: copie decupată, mișcată în jurul rădăcinii (pipăie burta)
      if (finPat > 0.001) {
        wctx.save()
        wctx.translate(FIN_ROOT.x, FIN_ROOT.y)
        wctx.rotate(0.24 * finPat)
        wctx.translate(-FIN_ROOT.x, -FIN_ROOT.y)
        wctx.beginPath()
        FIN_PATH.forEach(([x, y], i) => (i ? wctx.lineTo(x, y) : wctx.moveTo(x, y)))
        wctx.closePath(); wctx.clip()
        wctx.drawImage(base, 0, 0)
        wctx.restore()
      }

      // gura ÎNCHISĂ: buze desenate peste desenul cu gura căscată; apare doar cât falca e (aproape) închisă
      const closed = Math.max(0, Math.min(1, (-4 - jaw) / 7))
      if (closed > 0.01) {
        const s = fx.smile
        wctx.save()
        wctx.globalAlpha = closed
        wctx.beginPath()
        wctx.moveTo(68, 243)
        wctx.bezierCurveTo(150, 290 + 8 * s, 260, 285 + 6 * s, 346, 238 - 3 * s)
        wctx.lineTo(352, 330); wctx.lineTo(300, 420); wctx.lineTo(200, 455); wctx.lineTo(130, 408); wctx.lineTo(92, 365)
        wctx.quadraticCurveTo(70, 300, 68, 243)
        wctx.closePath()
        wctx.fillStyle = CREAM; wctx.fill()
        wctx.strokeStyle = INK; wctx.lineWidth = 4; wctx.lineCap = 'round'; wctx.lineJoin = 'round'
        wctx.beginPath()
        wctx.moveTo(68, 243)
        wctx.bezierCurveTo(150, 290 + 8 * s, 260, 285 + 6 * s, 346, 238 - 3 * s)
        wctx.stroke()
        wctx.beginPath(); wctx.moveTo(92, 365); wctx.quadraticCurveTo(70, 300, 68, 243); wctx.stroke()
        // gropița obrazului când zâmbește
        if (s > 0.3) {
          wctx.globalAlpha = closed * Math.min(1, (s - 0.3) / 0.5)
          wctx.beginPath(); wctx.moveTo(334, 232 - 3 * s); wctx.quadraticCurveTo(352, 232, 356, 252 - 3 * s); wctx.stroke()
        }
        wctx.restore()
      }

      // privirea țintită spre pește: acopăr ochiul cu alb și redesenez pupila mutată
      if (fx.gaze > 0.01) {
        const px = lerp(EYE.p0.x, EYE.p1.x, fx.gaze), py = lerp(EYE.p0.y, EYE.p1.y, fx.gaze)
        wctx.save()
        wctx.beginPath(); wctx.arc(EYE.x, EYE.y, EYE.white, 0, Math.PI * 2); wctx.clip()
        wctx.fillStyle = '#fffeff'; wctx.fillRect(EYE.x - 60, EYE.y - 60, 120, 120)
        wctx.fillStyle = INK
        wctx.beginPath(); wctx.arc(px, py, EYE.pupil, 0, Math.PI * 2); wctx.fill()
        wctx.fillStyle = '#fffeff'
        wctx.beginPath(); wctx.arc(px - 9, py - 10, 7, 0, Math.PI * 2); wctx.fill()
        wctx.restore()
      }

      // ochiul închis (cu ochiul): pleoapa coboară din sus; la capăt rămâne un arc zâmbitor
      if (lid > 0.02) {
        wctx.save()
        wctx.beginPath(); wctx.arc(EYE.x, EYE.y, EYE.ring, 0, Math.PI * 2); wctx.clip()
        const top = EYE.y - EYE.ring, edge = top + lid * EYE.ring * 2
        wctx.fillStyle = SKIN
        wctx.fillRect(EYE.x - EYE.ring, top, EYE.ring * 2, edge - top)
        wctx.strokeStyle = INK; wctx.lineWidth = 6; wctx.lineCap = 'round'
        wctx.beginPath()
        if (lid > 0.97) {
          wctx.moveTo(EYE.x - 32, EYE.y + 2); wctx.quadraticCurveTo(EYE.x, EYE.y + 24, EYE.x + 32, EYE.y + 2)
        } else {
          wctx.moveTo(EYE.x - EYE.ring, edge); wctx.quadraticCurveTo(EYE.x, edge + 10 * lid, EYE.x + EYE.ring, edge)
        }
        wctx.stroke()
        wctx.restore()
      }
    }

    const draw = (lumpU: number, lumpAmp = 0.1) => {
      compose()
      const W = width, H = height
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H + pad * 2)
      ctx.save()
      // poza generală: înclinare relaxată / îndreptare + piept umflat
      ctx.translate(W / 2, pad + H / 2); ctx.rotate(fx.rot); ctx.scale(1, fx.puff); ctx.translate(-W / 2, -(pad + H / 2))
      const sw = 900 / STRIPS, dw = W / STRIPS
      for (let i = 0; i < STRIPS; i++) {
        const u = (i + 0.5) / STRIPS
        const env = 0.06 + 0.94 * Math.pow(u, 2.2)
        const arg = phase - (u * Math.PI * 2) / cur.wave
        const headShake = Math.sin(phase * 1.7 + 1.3) * cur.head * Math.max(0, 1 - u * 3)
        const dy = (Math.sin(arg) * cur.amp * fx.ampMul * env + headShake) * H
        const slope = (Math.cos(arg) * cur.amp * fx.ampMul * env * ((Math.PI * 2) / cur.wave)) / (W / H)
        // cocoașa de înghițire: burta se umflă local
        const lump = lumpU >= 0 ? 1 + lumpAmp * Math.exp(-Math.pow((u - lumpU) / 0.15, 2)) : 1
        ctx.save()
        ctx.translate(i * dw + dw / 2, pad + H / 2 + dy)
        ctx.rotate(Math.atan(slope) * 0.5)
        ctx.drawImage(work, i * sw, 0, sw + 1, 498, -dw / 2 - 0.3, -H / 2, dw + 0.6, H * lump)
        ctx.restore()
      }
      ctx.restore()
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
      const ft = fxTarget(m, t), kf = 1 - Math.exp(-dt * 12)
      fx.smile += (ft.smile - fx.smile) * kf; fx.gaze += (ft.gaze - fx.gaze) * kf
      fx.rot += (ft.rot - fx.rot) * kf; fx.ampMul += (ft.ampMul - fx.ampMul) * kf; fx.puff += (ft.puff - fx.puff) * kf
      lid = lidAt(m, t); finPat = patAt(m, t)
      // falca: arc amortizat (pocnetul e rapid, căscatul — ușor elastic)
      const target = jawTarget(m, t, phase)
      const stiff = m === 'chomp' && t < 0.2 ? 900 : m === 'laugh' ? 500 : 260
      jawVel += (target - jaw) * stiff * dt
      jawVel *= Math.exp(-dt * (m === 'chomp' && t < 0.2 ? 18 : 16))
      jaw += jawVel * dt
      jaw = Math.max(JAW_CLOSED - 2, Math.min(JAW_OPEN + 3, jaw))
      const lumpU = m === 'chomp' && t > 0.18 ? 0.12 + Math.min((t - 0.18) / 0.9, 1) * 0.6 : -1
      if (m === 'pat') draw(0.45, 0.05 * finPat)
      else draw(lumpU)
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
