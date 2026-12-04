// Setările audio ale site-ului — o singură sursă de adevăr pentru TOATE sunetele
// (voce TTS, înregistrările din /public/sounds, clinchetele sintetizate din sound.ts).
//
//  • enabled — comutatorul general (butonul de difuzor din colțul paginii)
//  • volume  — 0…1, aplicat peste tot (TTS, <audio>, WebAudio)
//
// Se salvează în localStorage și se sincronizează între taburi. Fără dependențe:
// `useAudioSettings()` e un useSyncExternalStore peste un store minimal.
import { useSyncExternalStore } from 'react'

export interface AudioSettings {
  enabled: boolean
  volume: number
}

const STORAGE = 'eic_audio_v1'
const DEFAULTS: AudioSettings = { enabled: true, volume: 0.85 }

let state: AudioSettings = DEFAULTS
let loaded = false
const listeners = new Set<() => void>()

function clamp01(n: number) {
  return Math.min(1, Math.max(0, Number.isFinite(n) ? n : DEFAULTS.volume))
}

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    const raw = localStorage.getItem(STORAGE)
    if (!raw) return
    const p = JSON.parse(raw) as Partial<AudioSettings>
    state = {
      enabled: typeof p.enabled === 'boolean' ? p.enabled : DEFAULTS.enabled,
      volume: clamp01(p.volume ?? DEFAULTS.volume),
    }
    // Butonul de sunet (SoundToggle) nu mai e în layout, deci nu mai există cum să repornești sunetul.
    // Un „mut” sau un volum aproape de 0 rămas salvat din versiunea veche ar lăsa dispozitivul mut pentru
    // totdeauna → le ignorăm și ștergem valoarea salvată.
    if (!state.enabled || state.volume < 0.2) {
      state = DEFAULTS
      try { localStorage.removeItem(STORAGE) } catch { /* ignore */ }
    }
  } catch { /* localStorage blocat sau JSON stricat → rămân valorile implicite */ }
  window.addEventListener('storage', e => {
    if (e.key !== STORAGE) return
    loaded = false
    load()
    listeners.forEach(l => l())
  })
}

export function getAudioSettings(): AudioSettings {
  load()
  return state
}

export function setAudioSettings(patch: Partial<AudioSettings>) {
  load()
  state = {
    enabled: patch.enabled ?? state.enabled,
    volume: clamp01(patch.volume ?? state.volume),
  }
  try { localStorage.setItem(STORAGE, JSON.stringify(state)) } catch { /* ignore */ }
  listeners.forEach(l => l())
}

export function subscribeAudio(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function useAudioSettings(): AudioSettings {
  return useSyncExternalStore(subscribeAudio, getAudioSettings, () => DEFAULTS)
}

// Vibrație scurtă pe telefon (acolo unde există) — întărește feedback-ul
// fără să depindă de sunet; respectă și comutatorul „sunet oprit".
export function haptic(ms: number | number[] = 12) {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  if (!getAudioSettings().enabled) return
  try { navigator.vibrate(ms) } catch { /* ignore */ }
}
