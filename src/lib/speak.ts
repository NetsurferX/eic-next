import { getAudioSettings } from './audio'
import { unlockWebAudio } from './sound'

export type Accent = 'en-GB' | 'en-US'

// Un cache per-accent — nu unul singur global — pentru că acum pagina cere
// explicit voci diferite pentru coloane/cuvinte diferite (regula 6 din
// EiC — /learn — Modificări de implementat: æ și /o/ sunt britanice,
// restul americane).
const cachedVoices: Partial<Record<Accent, SpeechSynthesisVoice>> = {}

const PREFERRED_US = [
  'Google US English',
  'Microsoft Aria Online (Natural) - English (United States)',
  'Microsoft Guy Online (Natural) - English (United States)',
  'Samantha',
]

const PREFERRED_GB = [
  'Google UK English Female',
  'Google UK English Male',
  'Microsoft Libby Online (Natural) - English (United Kingdom)',
  'Microsoft Ryan Online (Natural) - English (United Kingdom)',
  'Daniel',
]

function pickVoiceForAccent(accent: Accent): SpeechSynthesisVoice | null {
  if (cachedVoices[accent]) return cachedVoices[accent]!
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length) return null

  const preferred = accent === 'en-GB' ? PREFERRED_GB : PREFERRED_US
  for (const name of preferred) {
    const match = voices.find(v => v.name === name)
    if (match) { cachedVoices[accent] = match; return match }
  }

  const exact = voices.find(v => v.lang === accent)
  if (exact) { cachedVoices[accent] = exact; return exact }
  const enAny = voices.find(v => v.lang.startsWith('en'))
  const fallback = enAny ?? voices[0]
  if (fallback) cachedVoices[accent] = fallback
  return fallback ?? null
}

// Chrome garbage-collects a SpeechSynthesisUtterance mid-speech if nothing
// outside the engine holds a reference to it (a long-standing Chrome bug) —
// keeping one alive at module scope is what actually stops the audio from
// silently dropping.
let liveUtterance: SpeechSynthesisUtterance | null = null

// Speaks a word. Returns a promise that resolves when speech ends (naturally
// or via stop()), plus a stop() to cut it short — mirrors the old
// audio.pause()-triggers-'pause'-event behaviour from the fetch-based version.
//
// onBoundary (opțional) transmite evenimentele REALE 'boundary' ale motorului
// de voce, cu charIndex/charLength — poziția exactă în `word` unde a ajuns
// pronunția. Nu toate vocile le trimit (multe voci offline de desktop nu
// raportează deloc boundary pentru un singur cuvânt), și cele care le trimit
// nu sunt neapărat per-literă — de-aia apelantul trebuie să aibă un fallback
// pe estimare (vezi estimateSpeechDurationMs mai jos) pentru cazul în care
// nu vine niciun eveniment.
// ── Înregistrări audio pre-înregistrate pentru sunete izolate (matchWord).
//    Cheia = textul trecut la speakWord (ex. matchWord din levels.ts).
//    Când există un fișier, se redă MP3-ul în loc de TTS — folosit la click
//    pe litera din capul coloanei, ritualul 3× de la deschiderea coloanei,
//    OnboardingSoundIntro și oriunde se apelează speakWord cu același text
//    (inclusiv în joc când vulpea „pronunță" sunetul). ──
const RECORDED_SAMPLES: Record<string, string> = {
  // Sunetul /eg/ pentru coloana /e/ — înregistrare furnizată.
  'egg': '/sounds/egg.mp3',
  // coloana /o/ (roz) — matchWord 'odd' din levels.ts: sunetul izolat în locul cuvântului „odd"
  'odd': '/sounds/odd.mp3',
  // coloana /i/ (roșu) — matchWord 'it' din levels.ts: sunetul izolat, voce feminină (liniștea de la început/sfârșit tăiată)
  'it': '/sounds/it.mp3',
  // cuvântul „moon" (coloana /u/) — înregistrare; se aude oriunde e rostit cuvântul (click pe cuvânt, repetări, jocuri)
  'moon': '/sounds/moon.mp3',
  // cuvântul „blue" (coloana /u/ pe /learn: moon, blue, fruit, soup) — înregistrare (US)
  'blue': '/sounds/blue.mp3',
  // cuvântul „fruit" (coloana /u/ pe /learn) — înregistrare furnizată; se aude oriunde e rostit cuvântul
  'fruit': '/sounds/fruit.mp3',
  // coloana /wɒ/ (simbolul „wa", negru–galben–negru) — matchWord 'wa' din levels.ts
  'wa': '/sounds/wa.mp3',
  // coloana /eỷ/ (/eɪ/) — matchWord din levels.ts
  'eỷ': '/sounds/ey.mp3',
  // coloana /æ/ — simbol afișat ₑa; matchWord 'æ'
  'æ': '/sounds/ae.mp3',
  'ae': '/sounds/ae.mp3',
  // coloana /u/ (uː) — close back rounded vowel
  'u': '/sounds/u.mp3',
  'ooh': '/sounds/u.mp3',
  // coloana /ʃ/ (sh) — voiceless postalveolar fricative
  'ʃ': '/sounds/sh.mp3',
  'sh': '/sounds/sh.mp3',
  // coloana /ỷ/ (/ɔɪ/, lecția „oi", roșu) — matchWord 'oy' din levels.ts; simbol afișat ỷ
  'oy': '/sounds/oy.mp3',
  'ỷ': '/sounds/oy.mp3',
  // coloana /dʒ/ (j / dj) — matchWord 'j'; sunet izolat (c_j.mp3)
  'j': '/sounds/j.mp3',
  'dʒ': '/sounds/j.mp3',
  'dj': '/sounds/j.mp3',
  // coloana /tʃ/ (ch / tch) — matchWord 'ch'; sunet izolat (c_ch2.mp3)
  'ch': '/sounds/ch.mp3',
  'tʃ': '/sounds/ch.mp3',
  'tch': '/sounds/ch.mp3',
  // sunetul /s/ (surd) — matchWord 's'; sunet izolat (01_s.webm, doar audio)
  's': '/sounds/s.mp3',
  // coloana ṡ (z, negru cu punct) — matchWord 'z'; sunet izolat /z/ (c_z.mp3)
  'z': '/sounds/z.mp3',
  'ṡ': '/sounds/z.mp3',
  // coloana /ə/ (schwa, negru) — matchWord 'uh'; sunet izolat (vocală centrală medie)
  // + coloana syllabic-lm (ə+ / l̩ m̩) — matchWord 'ə'
  'uh': '/sounds/schwa.mp3',
  'ə': '/sounds/schwa.mp3',
  'ə+': '/sounds/schwa.mp3',
  'schwa': '/sounds/schwa.mp3',
  // coloana f (gh/ph → /f/, verde deschis) — matchWord 'f'; sunet izolat (03_f.webm, doar audio)
  'f': '/sounds/f.mp3',
  'gh/ph': '/sounds/f.mp3',
  // coloana /θ ð/ (th) — coloana 16; matchWord 'th'; sunet izolat (c_th.mp3)
  'th': '/sounds/th.mp3',
  'θ': '/sounds/th.mp3',
  // coloana ð (th sonor, sublecția „dh") — matchWord 'dh'; sunet izolat /ð/ (c_dh.mp3, întreg)
  'dh': '/sounds/dh.mp3',
  'ð': '/sounds/dh.mp3',
  'θ/ð': '/sounds/th.mp3',
  // coloana đ (d-hat) — -ed → /t/; matchWord 't'; sunet izolat (c_t.mp3)
  't': '/sounds/t.mp3',
  'đ': '/sounds/t.mp3',
  'd-hat': '/sounds/t.mp3',
  // coloana /ʒ/ (zh, albastru) — matchWord 'zh'; sunet izolat standard (c_zh.mp3)
  'zh': '/sounds/zh.mp3',
  'ʒ': '/sounds/zh.mp3',
  // coloana /w/ (negru) — matchWord 'w'; sunet izolat (v_w_negru.mp3)
  'w': '/sounds/w.mp3',
}

// Copii egalizate ale înregistrărilor (public/sounds/n/): sunetele simbolurilor au volumul lui „æ”, cuvintele
// înregistrate pe cel al lui „moon”. Cardurile challenge cer originalele (`raw: true`), deci rămân cum erau.
const normalizedSrc = (src: string) => src.replace('/sounds/', '/sounds/n/')

let liveAudio: HTMLAudioElement | null = null

// Înregistrările sunt mici (5–40 KB); le preîncărcăm la prima ocazie liberă,
// ca primul click pe o literă să sune instant, nu după o cerere de rețea.
const primed = new Map<string, HTMLAudioElement>()

export function preloadSamples() {
  if (typeof window === 'undefined') return
  const base = Array.from(new Set(Object.values(RECORDED_SAMPLES)))
  const unique = [...base, ...base.map(normalizedSrc)]
  const run = () => {
    unique.forEach(src => {
      if (primed.has(src)) return
      const a = new Audio()
      a.preload = 'auto'
      a.src = src
      primed.set(src, a)
    })
  }
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback
  if (ric) ric(run)
  else setTimeout(run, 1200)
}

function silentSpeech(ms: number): { promise: Promise<void>; stop: () => void } {
  // Sunet oprit: păstrăm ritmul jocului (cine așteaptă promise-ul merge mai departe
  // după durata estimată), dar nu se aude nimic.
  let timer: ReturnType<typeof setTimeout> | null = null
  let resolveFn: () => void = () => {}
  const promise = new Promise<void>(resolve => {
    resolveFn = resolve
    timer = setTimeout(resolve, ms)
  })
  return { promise, stop: () => { if (timer) clearTimeout(timer); resolveFn() } }
}

function playRecordedSample(origSrc: string, raw = false): { promise: Promise<void>; stop: () => void } {
  const src = raw ? origSrc : normalizedSrc(origSrc)
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel()
  }
  if (liveAudio) {
    try { liveAudio.pause() } catch { /* ignore */ }
    liveAudio.src = ''
    liveAudio = null
  }

  const base = primed.get(src)
  const audio = base ? (base.cloneNode(true) as HTMLAudioElement) : new Audio(src)
  audio.volume = getAudioSettings().volume
  liveAudio = audio

  let settled = false
  let resolveFn: () => void = () => {}
  const promise = new Promise<void>(resolve => { resolveFn = resolve })
  const done = () => {
    if (settled) return
    settled = true
    if (liveAudio === audio) liveAudio = null
    resolveFn()
  }

  audio.addEventListener('ended', done, { once: true })
  audio.addEventListener('error', done, { once: true })

  // Pe iOS o clonă a unui element preîncărcat poate refuza redarea: încercăm o dată cu un element nou.
  void audio.play().catch(() => {
    if (settled) return
    const fresh = new Audio(src)
    fresh.volume = getAudioSettings().volume
    liveAudio = fresh
    fresh.addEventListener('ended', done, { once: true })
    fresh.addEventListener('error', done, { once: true })
    void fresh.play().catch(() => done())
  })

  return {
    promise,
    stop: () => {
      try { audio.pause() } catch { /* ignore */ }
      audio.src = ''
      if (liveAudio === audio) liveAudio = null
      done()
    },
  }
}

export interface SpeakOptions {
  onBoundary?: (charIndex: number, charLength: number) => void
  accent?: Accent   // implicit 'en-US' dacă lipsește
  rate?: number     // viteza TTS; implicit 0.85 (mai mic = mai rar)
  raw?: boolean     // true = înregistrarea originală, fără egalizarea de volum (cardurile challenge)
}

export function speakWord(word: string, options: SpeakOptions = {}): { promise: Promise<void>; stop: () => void } {
  if (typeof window === 'undefined') {
    return { promise: Promise.resolve(), stop: () => {} }
  }

  // Sunet oprit din butonul de difuzor → tăcere, dar cu ritmul păstrat.
  const settings = getAudioSettings()
  if (!settings.enabled) {
    return silentSpeech(estimateSpeechDurationMs(word, options.rate ?? 0.85))
  }

  // Preferă înregistrarea audio dacă există pentru acest text (sunet izolat)
  const key = word.trim().toLowerCase()
  const recorded = RECORDED_SAMPLES[key]
  if (recorded) {
    return playRecordedSample(recorded, options.raw)
  }

  if (!window.speechSynthesis) {
    return { promise: Promise.resolve(), stop: () => {} }
  }

  const synth = window.speechSynthesis
  synth.cancel() // stop any word still being spoken
  if (liveAudio) {
    try { liveAudio.pause() } catch { /* ignore */ }
    liveAudio.src = ''
    liveAudio = null
  }

  const accent = options.accent ?? 'en-US'
  const utterance = new SpeechSynthesisUtterance(word)
  liveUtterance = utterance // see comment above — prevents the GC-drop bug
  utterance.rate = options.rate ?? 0.85
  utterance.pitch = 1.0
  utterance.volume = settings.volume
  utterance.lang = accent

  const voice = pickVoiceForAccent(accent)
  if (voice) utterance.voice = voice

  let resolveFn: () => void = () => {}
  const promise = new Promise<void>(resolve => { resolveFn = resolve })
  const done = () => {
    if (liveUtterance === utterance) liveUtterance = null
    resolveFn()
  }

  utterance.addEventListener('end', done, { once: true })
  utterance.addEventListener('error', done, { once: true }) // fires on cancel() too

  if (options.onBoundary) {
    utterance.addEventListener('boundary', (e: SpeechSynthesisEvent) => {
      // charLength nu e în tipurile TS mai vechi ale DOM lib, deși e în spec.
      const charLength = (e as SpeechSynthesisEvent & { charLength?: number }).charLength ?? 1
      if (typeof e.charIndex === 'number') options.onBoundary!(e.charIndex, charLength)
    })
  }

  // cancel() is asynchronous under the hood in Chrome — calling speak()
  // in the very same tick can silently swallow the new utterance. A 0ms
  // timeout pushes speak() to the next tick, after cancel() has settled.
  // Chrome also sometimes leaves the engine in a "paused" state after a
  // cancel/tab-blur cycle, so resume() is called defensively first.
  setTimeout(() => {
    synth.resume()
    synth.speak(utterance)
  }, 0)

  return {
    promise,
    stop: () => {
      if (liveUtterance === utterance) liveUtterance = null
      synth.cancel()
    },
  }
}

// Estimare grosieră a duratei de pronunție a unui cuvânt — folosită DOAR ca
// fallback, când vocea curentă nu trimite deloc evenimente 'boundary' reale
// (vezi onBoundary de mai sus). Multe voci offline de desktop se comportă
// exact așa pentru un singur cuvânt.
export function estimateSpeechDurationMs(word: string, rate = 0.85): number {
  const MS_PER_CHAR = 105
  const MIN_MS = 380
  return Math.max(MIN_MS, (word.length * MS_PER_CHAR) / rate)
}

// Voice list loads asynchronously in some browsers — call once on app mount.
let unlockInstalled = false
function installAudioUnlock() {
  if (unlockInstalled || typeof window === 'undefined') return
  unlockInstalled = true
  // iOS 16.4+: implicit sunetul Web Audio respectă butonul de silențios al telefonului (și „nu se aude nimic”);
  // „playback” îl face să sune ca un joc/aplicație media.
  try {
    const as = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (as) as.type = 'playback'
  } catch { /* ignore */ }
  const unlock = () => {
    unlockWebAudio()
    // Deblochează sinteza vocală (iOS/Android acceptă prima vorbire doar dintr-un gest).
    try {
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(' ')
        u.volume = 0
        window.speechSynthesis.speak(u)
      }
    } catch { /* ignore */ }
    // Deblochează elementele <audio> (înregistrările din /sounds).
    try {
      const a = new Audio()
      a.muted = true
      void a.play().catch(() => {})
    } catch { /* ignore */ }
    ;(['pointerdown', 'touchend', 'click', 'keydown'] as const).forEach(ev => window.removeEventListener(ev, unlock, true))
  }
  ;(['pointerdown', 'touchend', 'click', 'keydown'] as const).forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }))
}

export function warmUpVoices() {
  installAudioUnlock()
  preloadSamples()
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.getVoices()
  window.speechSynthesis.onvoiceschanged = () => {
    delete cachedVoices['en-US']
    delete cachedVoices['en-GB']
  }
}