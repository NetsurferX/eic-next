// Mic sintetizator Web-Audio pentru sunetele de feedback — fără fișiere audio,
// fără dependențe. AudioContext-ul e creat leneș la prima folosire (trebuie să
// se întâmple într-un gest al utilizatorului, ex. click, ca să respecte politica
// de autoplay a browserelor).
//
// Toate sunetele trec printr-un singur „master" care respectă setările din
// lib/audio.ts (mut + volum), deci butonul de difuzor le controlează pe toate.
import { getAudioSettings, haptic } from './audio'

let ctx: AudioContext | null = null
let master: GainNode | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!getAudioSettings().enabled) return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    ctx = new Ctor()
    master = ctx.createGain()
    // Un compresor ușor: clinchetele suprapuse (acorduri, fanfară) nu mai „sparg".
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 4
    master.connect(comp)
    comp.connect(ctx.destination)
  }
  // iOS poate lăsa contextul „suspended” sau „interrupted” (apel, blocare ecran, schimbare de tab) → îl repornim la fiecare folosire
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  if (master) master.gain.value = getAudioSettings().volume
  return ctx
}

function out(): AudioNode | null {
  return master
}

function tone(
  freq: number,
  startAt: number,
  duration: number,
  gainPeak = 0.16,
  type: OscillatorType = 'triangle',
  slideTo?: number,
) {
  const c = getCtx()
  const dest = out()
  if (!c || !dest) return
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  const t0 = c.currentTime + startAt
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration)
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(gain)
  gain.connect(dest)
  osc.start(t0)
  osc.stop(t0 + duration + 0.05)
}

// ── Clinchetele existente (semnături neschimbate) ───────────────────────────

// Un „ding" luminos — la fiecare stea câștigată.
export function playStarChime() {
  tone(1046.5, 0, 0.32, 0.14, 'triangle') // C6
  haptic(18)
}

// Fanfară scurtă ascendentă cu o sclipire susținută — o dată pe nivel terminat.
export function playLevelFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
  notes.forEach((f, i) => tone(f, i * 0.11, 0.4, 0.15, 'triangle'))
  tone(1046.5, notes.length * 0.11 + 0.04, 0.7, 0.1, 'sine')
  tone(1318.5, notes.length * 0.11 + 0.04, 0.7, 0.06, 'sine') // E6 — o mică sclipire
  haptic([20, 40, 20, 40, 60])
}

// ── Sunete noi ──────────────────────────────────────────────────────────────

// Un „tic" foarte scurt și discret — apăsare pe plăci, litere, butoane.
export function playTap() {
  tone(880, 0, 0.07, 0.07, 'sine', 660)
  haptic(8)
}

// Răspuns corect: două note urcătoare, mai scurte decât fanfara.
export function playCorrect() {
  tone(659.25, 0, 0.16, 0.12, 'triangle') // E5
  tone(880, 0.09, 0.26, 0.12, 'triangle') // A5
  haptic(15)
}

// „Mai încearcă": două note coborâtoare, blânde — fără buzzer, fără rușine.
export function playTryAgain() {
  tone(392, 0, 0.18, 0.09, 'sine')        // G4
  tone(329.63, 0.12, 0.3, 0.09, 'sine')   // E4
  haptic(30)
}

// Ceva s-a deblocat (lecție, masă de lucru): arpegiu scurt cu o notă lungă deasupra.
export function playUnlock() {
  ;[392, 523.25, 659.25].forEach((f, i) => tone(f, i * 0.07, 0.25, 0.1, 'triangle'))
  tone(1046.5, 0.24, 0.55, 0.07, 'sine')
  haptic([15, 30, 15])
}

// „Vâjjj" — zgomot filtrat cu o baleiere în sus; pentru tranziții de pagină
// (poarta Play / EiC când plăcile dispar).
export function playWhoosh(durationSec = 0.7) {
  const c = getCtx()
  const dest = out()
  if (!c || !dest) return
  const len = Math.floor(c.sampleRate * durationSec)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const filter = c.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 1.2
  const t0 = c.currentTime
  filter.frequency.setValueAtTime(300, t0)
  filter.frequency.exponentialRampToValueAtTime(2800, t0 + durationSec * 0.8)
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(0.22, t0 + durationSec * 0.35)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(dest)
  src.start(t0)
  src.stop(t0 + durationSec + 0.05)
  haptic(12)
}

// Confirmare la schimbarea volumului din slider: un ton scurt la volumul nou.
export function playPreview() {
  tone(660, 0, 0.12, 0.1, 'sine')
}

// Deblocare audio pe telefoane/tablete (iOS Safari, Android Chrome): se apelează O DATĂ, din primul gest al
// utilizatorului. Repornește AudioContext-ul și redă un sample gol, ca sunetele următoare (apelate și din
// timeout-uri sau după animații) să nu mai fie blocate de politica de autoplay.
export function unlockWebAudio() {
  const c = getCtx()
  if (!c) return
  try {
    const b = c.createBuffer(1, 1, 22050)
    const src = c.createBufferSource()
    src.buffer = b
    src.connect(c.destination)
    src.start(0)
  } catch { /* ignore */ }
}
