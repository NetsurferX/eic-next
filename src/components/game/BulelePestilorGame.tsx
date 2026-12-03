'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { FoxMotion, type FoxMotionState } from '@/components/game/FoxMotion'
import { useSpringLook } from '@/components/game/useSpringLook'
import { HelpSign, HELP_SIGN_W } from '@/components/game/HelpSign'
import { WoodBucket } from '@/components/game/WoodBucket'
import { speakWord } from '@/lib/speak'
import WordRenderer from '@/components/WordRenderer'
import type { RenderNode } from '@/lib/renderNode'
import type { Lesson, LessonWord } from '@/lib/levels'
import { sameSound } from '@/lib/levels'
import { tricolorLetterStyle, TRICOLOR_BANDS, bandsFor, underlineColorFor, bandsCssVertical, type Bands } from '@/lib/tricolorStyle'
import { symbolView, gameSymbolView, bodyColorFor, CONSONANT_IDS, WHITE_OUTLINED_TEXT_STYLE } from '@/lib/symbolDisplay'
import { ringify } from '@/components/SymbolText'
import { StyledWaWord, WA_STYLED_WORDS, waTargetRange } from '@/components/game/StyledWaWord'
import { SharkSwimmer, SHARK_ASPECT, SHARK_MOUTH, type SharkMode } from './SharkSwimmer'

// ─────────────────────────────────────────────────────────────────────────
// Vulpea la pescuit (fost „Bulele Vulpii — pești”) — componentă NOUĂ, paralelă cu BuleleVulpiiGame.
// Același API ca BuleleVulpiiGame (lesson/distractorLessons/nextLesson/level/
// onFinish/onExit). Nefolosită în /learn. Nu modifică BuleleVulpiiGame.tsx, Mascot*.tsx, levels.ts sau altceva.
// Aceeași logică de joc (coadă 60/35/5, zona roz = indiciu, ajutor ×10,
// +1 / −1 / +2, prag 80%), cu vulpea animată din FoxMotion, dar:
//  • baloanele devin PEȘTI care înoată de la stânga la dreapta; unul care
//    ajunge la capăt fără apăsare corectă SCAPĂ (−1);
//  • vulpea stă pe un ponton și PESCUIEȘTE: la apăsare corectă undița
//    aruncă, peștele se colorează, e tras sus și cade cu capul în jos într-un TAZ;
//  • tazul (în locul acvariului pe celule) arată doar COZILE peștilor prinși,
//    în culoarea sunetului, iar pe taz scrie câți pești s-au prins. Peștele
//    scăpat nu pune coadă. Dinții dispar (nu mai au rol).
// ─────────────────────────────────────────────────────────────────────────

export type BulelePestilorLevel = 1 | 2 | 3
type Level = BulelePestilorLevel

export interface BulelePestilorResult { level: BulelePestilorLevel; rate: number; passed: boolean }

export interface BulelePestilorGameProps {
  lesson: Lesson
  distractorLessons?: Lesson[]
  nextLesson?: Lesson | null
  level?: BulelePestilorLevel
  onFinish?: (result: BulelePestilorResult) => void
  /** Dacă e dat, apare butonul „Ieși” (cu confirmare). */
  onExit?: () => void
  /** Amână (ms de la montare) doar primul pește + anunțul vocal — folosit de tranziția de lansare din overlay. */
  startDelayMs?: number
  /** Câți pești au mai rămas de jucat (pentru acvariul din overlay). */
  onProgress?: (remaining: number, total: number) => void
  /** Easy: nivelul se încheie fără ecran de rezultat („Reușit!/Mai încearcă”, „Reia”) — overlay-ul trece direct mai departe. */
  continuous?: boolean
}
type GroupKind = 'current' | 'distractor' | 'next'
interface Group { kind: GroupKind; lesson: Lesson }
interface QueueItem { group: Group }

function pickWord(lesson: Lesson): LessonWord {
  return lesson.words[Math.floor(Math.random() * lesson.words.length)]
}
function ttsWordFor(lesson: Lesson): string {
  return lesson.matchWord ?? lesson.words[0]?.text ?? lesson.letter
}
// Vulpea spune simbolul (cu accentul lecției: la coloana o = en-GB → /ɒ/ RP). La nivelul 3 spune apoi și cuvântul.
// `stillOn` oprește lanțul dacă între timp s-a dat pauză.
function sayAnnouncement(lesson: Lesson, word: LessonWord, level: Level, stillOn: () => boolean) {
  const accent = lesson.accent ?? 'en-US'
  if (level === 3) {
    speakWord(word.text, { accent: word.accent ?? accent })
    return
  }
  speakWord(ttsWordFor(lesson), { accent })
}

// Râsul răutăcios al rechinului (voce joasă, lentă); tăcut dacă browserul nu are sinteză vocală.
function evilLaugh() {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const u = new SpeechSynthesisUtterance('Mwa ha ha ha!')
    u.lang = 'en-US'; u.pitch = 0.2; u.rate = 0.75; u.volume = 1
    window.speechSynthesis.speak(u)
  } catch { /* fără sunet */ }
}

const TOTAL = 5
// Secvența peștilor (și a sunetelor lor) e FIXĂ, în ordinea asta:
//   1. sunetul de antrenat — prima redare
//   2. sunetul de antrenat — a doua redare
//   3. sunetul anterior (cel mai recent dintre cele învățate înainte)
//   4. sunetul de antrenat — din nou
//   5. sunetul nou (coloana următoare)
// Dacă nu există un sunet anterior (prima coloană), locul 3 e tot sunetul de antrenat; dacă nu există
// unul nou, locul 5 ia al doilea sunet anterior, iar în lipsa lui, tot sunetul de antrenat.
// Easy (joc continuu): 3 pești pe nivel — de două ori sunetul de antrenat (simbolul standard) și o dată sunetul
// următor; 3 niveluri × 3 = 9 pești în total.
function buildQueue(current: Group, distractors: Group[], next: Group | null, easy = false): QueueItem[] {
  const previous = distractors[0] ?? current
  const last = next ?? distractors[1] ?? current
  if (easy) return [current, current, last].map(group => ({ group }))
  return [current, current, previous, current, last].slice(0, TOTAL).map(group => ({ group }))
}
// Lecțiile peștilor din joc, în ordinea cozii — acvariul din titlu își colorează peștii după ele.
export function aquariumLessons(lesson: Lesson, distractorLessons: Lesson[], nextLesson: Lesson | null, easy = false): Lesson[] {
  return buildQueue(
    { kind: 'current', lesson },
    distractorLessons.map(l => ({ kind: 'distractor' as const, lesson: l })),
    nextLesson ? { kind: 'next', lesson: nextLesson } : null,
    easy,
  ).map(q => q.group.lesson)
}

// ── geometrie ──
// Pe desktop (ecran lat + mouse) tot jocul (scenă, pești, vulpe, text) se scalează uniform, ca suprafața lui să fie mai mare;
// factorul se calculează din spațiul rămas în card (lățime și înălțime), cel mult atât:
const DESKTOP_MAX_SCALE = 1.5
const MIN_SCALE = 0.4             // cât de mult se poate micșora jocul ca să încapă pe ecran
const BASE_W = 680              // lățimea de proiectare a jocului (px)
const TITLE_EXTRA = 0          // px de spațiu în plus sub titlu la scara 2× (acvariul și „practice” cresc cu aceeași scară); vezi globals.css
const STAGE_H = 380
// Telefon (scena sub 520px lățime): înălțimea rezervată pentru tot ce e în afara scenei
// (padding overlay + titlu + bara de sus + butoanele de răspuns + numărătoarea de final),
// ca totul să încapă pe ecran FĂRĂ scroll. Ajustabil aici.
const PHONE_RESERVED = 230
const PHONE_MIN_STAGE = 250
const SKY_H = 130            // zona de sus: ponton + vulpe + acvariu
const SAND_H = 16
// Ritm (mai lent decât prima variantă: 6000 / 1300 / 250) — ajustabil aici.
const SWIM_MS = 10000   // traversarea completă a apei
const NEXT_FISH_DELAY_MS = 800
const ROBBED_FADE_MS = 1500   // nivelul 3: peștele păgubit dispare în 1,5 s (rechinul stă și râde)
const SHARK_EXIT_MS = 1100    // nivelul 3: durata plecării rechinului
const FISH_ENTER_MS = 900     // nivelul 3: intrarea laterală a peștelui următor
const FISH_FONT = 25     // mărimea literelor din pești: ACEEAȘI la toți (px); peștele se face mai lat/îngust după numărul de litere
const FISH_BASE_W = 140, FISH_BASE_H = 70
const FISH_H_PER_W = 0.7 / 2   // proporția creșterii: la o creștere în lungime de 2, înălțimea crește cu 0,7
// înălțimea crește doar cu 0,35 din ritmul lungimii (față de peștele de bază 140×70)
const fishHeightFor = (w: number) => Math.round(FISH_BASE_H * (1 + FISH_H_PER_W * (w / FISH_BASE_W - 1)))
const FISH_MIN_W = 110
const LABEL_PAD = 8      // rezervă (unități viewBox) între litere și marginea etichetei: literele nu ating peștele
const FISH_MAX_W = 460
function fishWidthFor(len: number): number {
  // textul (litere + spațiere) trebuie să încapă în etichetă (LABEL.w − 2 unități din 100): W = (0.65 + ls) · len · FONT / ((LABEL.w − 2)/100)
  const w = ((0.65 + LABEL.ls) * Math.max(len, 1) * FISH_FONT * 100) / (LABEL.w - LABEL_PAD)
  return Math.round(Math.max(FISH_MIN_W, Math.min(FISH_MAX_W, w)))
}
const SHARK_W_MAX = 260   // lățimea rechinului desenat (pe ecrane înguste se micșorează)
const SHARK_ARM_MS = 2400       // de la pornirea rechinului: gura se căscă larg și vulpia aruncă ața spre pește
const SHARK_SUCK_MS = 380       // peștele e tras în gură
const SHARK_CHOMP_MS = 1000     // pocnetul fălcii + înghițirea (apoi râde)
const SHARK_STAY_MS = 3800      // de la „înghițit” până pleacă rechinul (pocnet + râs)
const sharkSize = (W: number) => {
  const w = Math.round(Math.min(SHARK_W_MAX, Math.max(170, W * 0.38)))
  return { w, mx: SHARK_MOUTH.x * w, my: SHARK_MOUTH.y * w * SHARK_ASPECT }
}
const FROM_RIGHT_P = 0.75   // șansa ca peștele să vină din dreapta (spre vulpe); restul vin din stânga
const TRY_AGAIN_MS = 2000   // cât stă ovalul „TRY AGAIN” pe scenă după un eșec
const START_HOLD_MS = 0      // pauza de la apariție ELIMINATĂ (înainte 3000): peștele înoată imediat
const ANNOUNCE_BUBBLE_MS = 3000   // bula comics a vulpii rămâne vizibilă atât (nu mai ține peștele pe loc)
const HINT_AT = 80           // la 80% parcurs (mai are 20%) vulpea repetă anunțul, peștele stă iar 3 s
const HINT_HOLD_MS = 3000
const PULL_MS = 1900
const HOLD_MS = 2500    // peștele prins stă nemișcat (atârnat de undiță) cât se repetă sunetul
const SWAY_PX = 5       // legănare foarte ușoară în pauză: deplasare laterală maximă (px)
const SWAY_ROT = 0.07   // ... și înclinare maximă (rad, ~4°)
const SWAY_CYCLES = 2   // câte balansări complete în pauză
const DROP_SPEED = 2    // zborul spre taz: viteză dublă față de înainte
// Ordinea: aruncare (cârligul ajunge în buza peștelui) → PAUZĂ cu legănare, cu peștele încă în apă, prins de buză
//          → zbor direct în taz. Durata totală e aceeași ca înainte.
const CAST_MS = PULL_MS * 0.3
// Zborul direct în taz preia timpul fostei „ridicări" + zborul vechi (durata totală rămâne aceeași).
const FLY_MS = PULL_MS * 0.3 + (PULL_MS * 0.4) / DROP_SPEED
const PULL_TOTAL_MS = CAST_MS + HOLD_MS + FLY_MS
const FOX_LEFT = 78   // vulpea e mutată spre dreapta ca tazul să stea lângă ea, pe ponton (înainte 14)
const FOX_SIZE = 84
const TIP = { x: FOX_LEFT + 138, y: SKY_H - 84 }      // vârful undiței (în repaus)
const ROD_BASE = { x: FOX_LEFT + 52, y: SKY_H - 38 }  // mânerul pornește exact din lăbuța din față
const FLOAT = { x: FOX_LEFT + 146, y: SKY_H + 3 }     // pluta, la suprafața apei
const mouthDist = (fishW: number) => 0.42 * fishW      // distanța centru → gură
const NEUTRAL = '#f4f1ea'
// Fundalul butonului de răspuns pentru coloana /əʊ/ — aceleași 3 benzi ca peștele (TRICOLOR_BANDS)
// Tazul cu pești (sus-dreapta): w/h = dimensiunea desenului; rim = y-ul buzei tazului
// coșul de lemn e desenat în coordonate 104x112 (BUCKET_VB) și afișat la 30% (de 2 ori mai mic decât tazul de dinainte, scara 0.6)
const BUCKET_VB = { w: 104, h: 112, rim: 30 }
const BUCKET_SCALE = 0.3
const BUCKET = { w: BUCKET_VB.w * BUCKET_SCALE, h: BUCKET_VB.h * BUCKET_SCALE, rim: BUCKET_VB.rim * BUCKET_SCALE, top: SKY_H - 10 - BUCKET_VB.h * BUCKET_SCALE, left: 8 }   // tazul stă pe ponton, în stânga vulpii

type Zone = 'blue' | 'pink'
type FState = 'swimming' | 'hooked' | 'miss'
interface LiveFish {
  id: number; qi: number; group: Group; word: LessonWord
  y: number; phase: number; progress: number; zone: Zone; state: FState
  dir: 1 | -1   // 1 = înoată stânga→dreapta, -1 = dreapta→stânga
}
interface Cell { filled: boolean; lesson: Lesson | null; bonus: boolean }

let fishSeq = 0

function fishX(progress: number, W: number, dir: 1 | -1 = 1) {
  return (dir === 1 ? -0.08 + 1.16 * (progress / 100) : 1.08 - 1.16 * (progress / 100)) * W
}
function fishY(f: LiveFish, p: number) { return f.y + Math.sin((p / 100) * Math.PI * 4 + f.phase) * 8 }
// Poziția peștelui care înoată = un singur transform (GPU), scris direct pe element la fiecare frame.
function swimTransform(f: LiveFish, p: number, W: number) {
  const dy = Math.cos((p / 100) * Math.PI * 4 + f.phase) * 8 * Math.PI * 4 / 100
  const dx = 1.16 * W / 100
  const tilt = f.state === 'swimming' ? ((f.dir ?? 1) * Math.atan2(dy, dx) * 180) / Math.PI : 0
  return `translate3d(${fishX(p, W, f.dir ?? 1).toFixed(1)}px, ${fishY(f, p).toFixed(1)}px, 0) translate(-50%,-50%) rotate(${tilt.toFixed(2)}deg)`
}
// Lanseta: `bend` 0 = repaus, 1 = încordată de pește.
function rodGeom(bend: number) {
  const tip = { x: TIP.x, y: TIP.y + 6 * bend }
  const mid = { x: (ROD_BASE.x + tip.x) / 2, y: (ROD_BASE.y + tip.y) / 2 }
  const c = { x: mid.x + lerp(-5, 2, bend), y: mid.y + lerp(-9, 9, bend) }
  return { tip, d: `M${ROD_BASE.x} ${ROD_BASE.y} Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${tip.x} ${tip.y.toFixed(1)}` }
}
// Nodurile motorului (/api/words) — cache de modul, ca să nu recerem la fiecare nivel/pagină.
const nodesCache = new Map<string, RenderNode[]>()
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// ── etichetă pe pește: aceleași reguli de culoare ca /learn (MarkedWord) ──
// Cât peștele înoată e neutru (negru pe alb); la prindere, grupul-țintă ia culoarea
// din motor: vocale/w/y colorate, /əʊ/ = tricolor pe FIECARE literă (cf. /learn),
// /ɔɪ/ = ultima literă cu diacritic roșu. Consoanele rămân negre.
const OFFGLIDE: Record<string, string> = { y: 'ỷ', Y: 'Ỷ', i: 'ỉ', I: 'Ỉ' }
const isVowelLike = (ch: string) => /[aeiouwy]/i.test(ch)

function symbolNode(lesson: Lesson, word?: LessonWord): { node: ReactNode; len: number } {
  const sv = gameSymbolView(lesson)
  // gh/ph: butonul e „f”, dar peștele poartă „ph”/„gh” (după cuvântul lui)
  // sh: bază „sh” pe buton/cap; pe pește: t̂ (t cu CIRCUMFLEX) pt ti/ci/si; ŝ pt s; ŝŝ pt ss (mission)
  let txt = lesson.id === 'gh-ph-f' && word ? word.mark : sv.text
  // ə+: butonul/bula arată „ə+”, dar peștele poartă varianta cuvântului (l din little/table, m din rhythm…),
  // albă cu chenar negru, formatată ca simbolul de bază (sv.whiteOutlined → WHITE_OUTLINED_TEXT_STYLE)
  if (lesson.id === 'syllabic-lm' && word) txt = word.mark.toLowerCase() === 'le' ? 'l' : word.mark
  if (lesson.id === 'sh' && word) {
    const m = word.mark.toLowerCase()
    if (m === 'ti' || m === 'ci' || m === 'si') txt = 't̂'
    else if (m === 's') txt = 'ŝ'
    else if (m === 'ss') txt = 'ŝŝ'   // mission: ambele „s” sunt /ʃ/ — la fel ca în tabelul de variante din coloană (și ca glifa motorului)
  }
  const style: CSSProperties = sv.tricolor ? tricolorLetterStyle(6, sv.bands === TRICOLOR_BANDS ? 0.8 : 1, sv.bands)
    : sv.whiteOutlined ? WHITE_OUTLINED_TEXT_STYLE
    : { color: sv.color }
  return { node: <span style={style}>{ringify(txt)}</span>, len: txt.replace(/[\u200D\u030A]/g, '').length }
}

// Literele-țintă ale unui cuvânt: [început, sfârșit) — una sau mai multe. Implicit PRIMA apariție a lui `mark` (ca până acum);
// excepții, ca jocul să marcheze aceeași literă ca /learn:
//  • coloana wa: litera „wa" din stilul coloanei (someone → al doilea „o", nu primul);
//  • church: ambele „ch" sunt /tʃ/ → se marchează amândouă.
const ALL_OCCURRENCES = new Set(['ch:church'])
function targetRanges(lessonId: string, word: LessonWord): [number, number][] {
  if (lessonId === 'wa') {
    const r = waTargetRange(word.text)
    if (r) return [r]
  }
  const text = word.text.toLowerCase(), m = word.mark.toLowerCase()
  const first = text.indexOf(m)
  if (first === -1) return []
  if (!ALL_OCCURRENCES.has(`${lessonId}:${text}`)) return [[first, first + m.length]]
  const out: [number, number][] = []
  for (let i = first; i !== -1; i = text.indexOf(m, i + m.length)) out.push([i, i + m.length])
  return out
}

function buildLabel(lesson: Lesson, level: Level, word: LessonWord, solved: boolean): { node: ReactNode; len: number } {
  const flat = lesson.id === 'o'   // coloana o: roz complet, fără negru
  // Nivelul 3: peștele poartă cuvântul, complet prelucrat — mai puțin litera/literele antrenate,
  // care rămân neutre, devin subțiri și oscilează sus-jos (2 s per oscilație) până se apasă butonul potrivit.
  if (level === 3) {
    const text = word.text
    const nodes = nodesCache.get(text.toLowerCase())
    const ranges = targetRanges(lesson.id, word)
    const range: [number, number][] | undefined = !solved && ranges.length ? ranges : undefined
    // coloana wa: cuvintele cu stil pe literă (once, one, someone, croissant) arată ca în coloană (StyledWaWord)
    const waStyled = lesson.id === 'wa' ? WA_STYLED_WORDS[text.toLowerCase()] : undefined
    if (waStyled) return { node: <span style={{ color: '#333' }}><StyledWaWord text={text} segs={waStyled} pulse={!solved} /></span>, len: text.length }
    // aceleași setări de afișare ca în coloană: zh → s afișat š, d-hat → d negru
    if (nodes) return { node: <WordRenderer nodes={nodes} wordStr={text} flatSimple={flat} blackD={lesson.id === 'd-hat'} zhDisplay={lesson.id === 'zh'} pulseRange={range} />, len: text.length }
    if (!ranges.length) return { node: <span style={{ color: '#333' }}>{text}</span>, len: text.length }
    const idx = ranges[0][0]
    const markEnd = ranges[ranges.length - 1][1]
    const triBands = bandsFor(lesson.id)
    const tri = !!triBands
    return {
      len: text.length,
      node: (
        <span style={{ color: '#333' }}>
          {text.slice(0, idx)}
          {[...text.slice(idx, markEnd)].map((ch, k, arr) => {
            if (!solved) return <span key={k} className="eic-pulse">{ch}</span>
            if (triBands && isVowelLike(ch)) return <span key={k} style={{ ...tricolorLetterStyle(2, triBands === TRICOLOR_BANDS ? 0.8 : 1, triBands), textDecorationColor: underlineColorFor(triBands) }}>{ch}</span>
            if (lesson.id === 'y' && k === arr.length - 1) return <span key={k} style={{ color: '#CC0000' }}>{OFFGLIDE[ch] ?? ch}</span>
            return <span key={k} style={isVowelLike(ch) ? { color: bodyColorFor(lesson) } : undefined}>{ch}</span>
          })}
          {text.slice(markEnd)}
        </span>
      ),
    }
  }
  // Nivelul 1: peștele e colorat (corpul), iar la consoane poartă și simbolul din prima clipă.
  // Nivelul 2: peștele vine gol; la apăsarea corectă primește simbolul și culoarea.
  if (solved || (level === 1 && CONSONANT_IDS.has(lesson.id))) return symbolNode(lesson, word)
  return { node: null, len: Math.max(gameSymbolView(lesson).text.replace(/[\u200D\u030A]/g, '').length, 1) }
}

// Eticheta albă a peștelui (spațiul pentru cuvânt), în unități viewBox (100 lățime). Capul (ochiul la x≈84) e spre dreapta:
// eticheta s-a lungit spre cap (x 22 → 79), în contul părții colorate a capului; ls = distanța dintre litere (em).
const LABEL = { x: 22, w: 57, ls: 0.08 }

// ── peștele (SVG), cu CAPUL spre dreapta (sensul de înot) ──
function FishSvg({ body, tricolor = false, bands = TRICOLOR_BANDS, label, len, width, wag = true, swallowed = false, mouthOpen = false, dir = 1 }: {
  body: string; tricolor?: boolean; bands?: Bands; label: ReactNode; len: number; width: number; wag?: boolean
  swallowed?: boolean   // a înghițit cârligul cu vierme: zâmbește, ne face cu ochiul o dată și dă o dată din coadă
  mouthOpen?: boolean   // răspuns corect: gura se deschide cât cârligul cu vierme ajunge la ea, apoi se închide (înghite)
  dir?: 1 | -1
}) {
  const gid = useId().replace(/:/g, '')
  const height = fishHeightFor(width)
  const sx = width / (2 * height)   // cât de întins e peștele pe orizontală față de desenul de bază (100×50)
  const eyeFix = `translate(16 21) scale(${(1 / sx).toFixed(4)} 1) translate(-16 -21)`   // ochiul rămâne rotund
  const fill = tricolor ? `url(#${gid})` : body
  // mărimea literelor: cuvântul (cu spațierea dintre litere) încape în etichetă, cu ~1 unitate rezervă pe margini
  void len   // mărimea literelor e fixă (FISH_FONT); lungimea cuvântului hotărăște doar lățimea peștelui (fishWidthFor)
  return (
    <div style={{ position: 'relative', width, height }}>
      <svg width={width} height={height} viewBox="0 0 100 50" preserveAspectRatio="none" style={{ overflow: 'visible', display: 'block', transform: 'scaleX(var(--flip, 1))' }} aria-hidden="true">
        {tricolor && (
          <defs>
            <linearGradient id={gid} x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor={bands[0]} /><stop offset="33%" stopColor={bands[0]} />
              <stop offset="33%" stopColor={bands[1]} /><stop offset="66%" stopColor={bands[1]} />
              <stop offset="66%" stopColor={bands[2]} /><stop offset="100%" stopColor={bands[2]} />
            </linearGradient>
          </defs>
        )}
        <g transform="translate(100,0) scale(-1,1)">
          <path className={swallowed ? 'pf-tail-once' : wag ? 'pf-tail' : undefined} d="M80 25 L99 7 Q92 25 99 43 Z" fill={fill} stroke="#1a1006" strokeWidth="2" strokeLinejoin="round" />
          <path d="M34 9 Q50 -3 67 10 Z" fill={fill} stroke="#1a1006" strokeWidth="2" strokeLinejoin="round" />
          <path d="M6 25 C12 8 40 4 62 8 C74 11 80 20 82 25 C80 30 74 39 62 42 C40 46 12 42 6 25 Z" fill={fill} stroke="#1a1006" strokeWidth="2.2" />
          <path d="M52 44 Q58 50 66 44 Z" fill={fill} stroke="#1a1006" strokeWidth="1.6" strokeLinejoin="round" />
          {swallowed ? (
            <>
              {/* prins: zâmbet prietenos; ochiul ne privește drept și ne face cu ochiul o dată (pf-wink), apoi coada dă o dată (pf-tail-once) */}
              <path d="M7 24.6 Q15 31 23.5 25" fill="none" stroke="#1a1006" strokeWidth="1.8" strokeLinecap="round" />
              <g transform={eyeFix}><g className="pf-wink">
                <circle cx="16" cy="21" r="4.4" fill="#f7f2de" stroke="#1a1006" strokeWidth="1.3" />
                <circle cx="16" cy="21" r="2.2" fill="#111" />
              </g></g>
            </>
          ) : (
            <>
              {mouthOpen ? (
                <>
                  {/* gura deschisă: deschizătură simplă, fără buze (cârligul cu vierme intră în ea) */}
                  <path d="M6.5 25.5 L27 24.5 Q22 37 12 33.5 Z" fill="#1a1006" stroke="#1a1006" strokeWidth="1.4" strokeLinejoin="round" />
                </>
              ) : (
                /* gura închisă la înot: doar o linie */
                <path d="M6.5 25.5 Q15 26.8 23 25.8" fill="none" stroke="#1a1006" strokeWidth="1.8" strokeLinecap="round" />
              )}
              <g transform={eyeFix}>
                <circle cx="16" cy="21" r="4.4" fill="#f7f2de" stroke="#1a1006" strokeWidth="1.3" />
                <circle cx="15.2" cy="21" r="2.2" fill="#111" />
              </g>
            </>
          )}
        </g>
        <rect x={LABEL.x} y="10" width={LABEL.w} height="30" rx={Math.min(15 / sx, LABEL.w / 2)} ry="15" fill="rgba(255,255,255,.95)" stroke="rgba(0,0,0,.2)" strokeWidth="1" />
      </svg>
      <div style={{
        // la pește întors (--flip = -1) eticheta se oglindește odată cu desenul: x' = 100 − x − w
        position: 'absolute', left: `calc(${LABEL.x}% + (1 - var(--flip, 1)) * ${(100 - 2 * LABEL.x - LABEL.w) / 2}%)`, top: '20%', width: `${LABEL.w}%`, height: '60%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        // paddingLeft = spațierea de după ultima literă, ca textul să rămână centrat
        fontWeight: 700, lineHeight: 1, whiteSpace: 'nowrap', letterSpacing: `${LABEL.ls}em`, paddingLeft: `${LABEL.ls}em`, fontSize: FISH_FONT,
      }}>
        {label}
      </div>
    </div>
  )
}

// Bâzâit neplăcut (două unde dezacordate) pentru răspuns greșit — doar aici, fără a atinge lib/sound.ts.
function playBuzzer() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.18, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    g.connect(ctx.destination)
    for (const f of [110, 117]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'; o.frequency.value = f
      o.connect(g); o.start(); o.stop(ctx.currentTime + 0.4)
    }
    window.setTimeout(() => ctx.close(), 600)
  } catch { /* fără sunet dacă audio e blocat */ }
}


// ── Acvariul de deasupra scenei (calculator/tabletă): TOTAL pești înoată liber; la fiecare pește încheiat
//    (prins sau scăpat) unul dispare din acvariu, deci rămân tot mai puțini. ──
// Lățimile sunt de 1,5× față de varianta inițială (24/22/26/22/24); y e coborât ca peștii mai mari să încapă în elipsă.
const AQ_FISH = [
  { y: 12, d: 6,   dl: -2,  w: 36 },
  { y: 22, d: 8,   dl: -5,  w: 33 },
  { y: 30, d: 5.5, dl: -3,  w: 39 },
  { y: 37, d: 9,   dl: -7,  w: 33 },
  { y: 26, d: 7,   dl: -1,  w: 36 },
  // doar pentru Easy (9 pești: 3 niveluri × 3)
  { y: 17, d: 7.5, dl: -4,  w: 34 },
  { y: 33, d: 6.5, dl: -6,  w: 36 },
  { y: 24, d: 8.5, dl: -2.5, w: 33 },
]
// Peștii din acvariu păstrează silueta de pește-clovn (corp, aripioare, contur negru), dar NU sunt vărgați implicit:
// corpul și aripioarele au culoarea peștelui din joc de pe aceeași poziție în coadă, iar dungile apar doar dacă
// simbolul lui le are (tricolor / negru–galben–negru → cele 3 benzi, ca în joc).
const CLOWN_BODY = 'M6 25 C12 8 40 4 62 8 C74 11 80 20 82 25 C80 30 74 39 62 42 C40 46 12 42 6 25 Z'
const CLOWN_INK = '#1a1006'
export function AquariumFish({ lesson, width }: { lesson: Lesson; width: number }) {
  const gid = useId().replace(/:/g, '')
  const bands = bandsFor(lesson.id)
  const fill = bands ? `url(#${gid}-c)` : bodyColorFor(lesson)
  return (
    <svg width={width} height={width / 2} viewBox="0 0 100 50" style={{ overflow: 'visible', display: 'block' }} aria-hidden="true">
      <defs>
        {bands && (
          <linearGradient id={`${gid}-c`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0%" stopColor={bands[0]} /><stop offset="33%" stopColor={bands[0]} />
            <stop offset="33%" stopColor={bands[1]} /><stop offset="66%" stopColor={bands[1]} />
            <stop offset="66%" stopColor={bands[2]} /><stop offset="100%" stopColor={bands[2]} />
          </linearGradient>
        )}
      </defs>
      <g transform="translate(100,0) scale(-1,1)">
        <path className="pf-tail" d="M80 25 L99 7 Q92 25 99 43 Z" fill={fill} stroke={CLOWN_INK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M34 9 Q50 -3 67 10 Z" fill={fill} stroke={CLOWN_INK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d={CLOWN_BODY} fill={fill} />
        <path d={CLOWN_BODY} fill="none" stroke={CLOWN_INK} strokeWidth="2.6" />
        <path d="M7 27 Q14 31 21 28" fill="none" stroke={CLOWN_INK} strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="21" r="4.6" fill="#f7f2de" stroke={CLOWN_INK} strokeWidth="1.4" />
        <circle cx="15.2" cy="21" r="2.3" fill="#111" />
      </g>
    </svg>
  )
}
export function Aquarium({ lessons, total, remaining }: { lessons: Lesson[]; total: number; remaining: number }) {
  return (
    <div className="pf-aquarium" role="img" aria-label={`${remaining} pești rămași`}>
      <div className="pf-aq-sand" aria-hidden="true" />
      {AQ_FISH.slice(0, total).map((f, i) => (
        <div
          key={i}
          className="pf-aq-slot"
          style={{ top: f.y, ['--d' as string]: `${f.d}s`, ['--dl' as string]: `${f.dl}s`, ['--w' as string]: `${f.w}px` } as CSSProperties}
        >
          <div className={`pf-aq-life${i < total - remaining ? ' is-out' : ''}`}>
            <div className="pf-aq-flip">
              <div className="pf-aq-bob" style={{ animationDelay: `${f.dl / 3}s` }}>
                <AquariumFish lesson={lessons[i] ?? lessons[0]} width={f.w} />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function BulelePestilorGame({
  lesson, distractorLessons = [], nextLesson = null, level = 1, onFinish, onExit, startDelayMs = 0, onProgress, continuous = false,
}: BulelePestilorGameProps) {
  const currentGroup: Group = { kind: 'current', lesson }
  const distractorGroups: Group[] = distractorLessons.map(l => ({ kind: 'distractor', lesson: l }))
  const nextGroup: Group | null = nextLesson ? { kind: 'next', lesson: nextLesson } : null

  const [queueLen, setQueueLen] = useState(0)
  const [fish, setFish] = useState<LiveFish | null>(null)
  const [pull, setPull] = useState(false)
  const [swallowed, setSwallowed] = useState(false)   // peștele a înghițit cârligul cu vierme (vulpea râde)
  const wormRef = useRef<SVGPathElement | null>(null)
  const [, setNodesVer] = useState(0)
  const [cells, setCells] = useState<Cell[]>([])
  const [resolved, setResolved] = useState(0)   // peștii încheiați (prinși sau scăpați) → tot atâția dispar din acvariu
  // Telefon (scena sub 520px lățime): scenă calculată din înălțimea ecranului, scorul urcă în bara de sus
  // (nu mai există rând separat jos), ca totul să încapă fără scroll (și în overlay-ul din /learn).
  const [stageH, setStageH] = useState(STAGE_H)
  const [compact, setCompact] = useState(false)
  const caughtCount = cells.filter(c => c.filled).length
  useEffect(() => { if (queueLen > 0) onProgress?.(Math.max(queueLen - resolved, 0), queueLen) }, [queueLen, resolved]) // eslint-disable-line react-hooks/exhaustive-deps
  const bucketId = useId().replace(/:/g, '')
  const [score, setScore] = useState(0)
  const [hearts, setHearts] = useState(10)
  const [fourthVisible, setFourthVisible] = useState(false)
  const [hintGroup, setHintGroup] = useState<Group | null>(null)
  const [scoreFlash, setScoreFlash] = useState(false)
  const [helpMessage, setHelpMessage] = useState<string | null>(null)
  const [cheer, setCheer] = useState(false)
  const [done, setDone] = useState<null | { rate: number; passed: boolean }>(null)
  const [paused, setPaused] = useState(false)
  const [announce, setAnnounce] = useState<Lesson | null>(null)   // bula comics de lângă capul vulpii
  const [buzzId, setBuzzId] = useState<string | null>(null)       // butonul care „protestează” (răspuns greșit)
  const [sharkApproaching, setSharkApproaching] = useState(false)
  // Rechinul traversează scena pe lângă pește (de la dreapta la stânga) și fură literele-țintă când ajunge la ele;
  // apoi își continuă drumul până iese din scenă (de aceea are stare proprie după mușcătură).
  const [sharkLeaving, setSharkLeaving] = useState(false)   // după furt: rămâne pe loc și râde, apoi pleacă
  const [sharkExiting, setSharkExiting] = useState(false)   // faza finală: rechinul înoată spre stânga și iese
  const [sharkSpec, setSharkSpec] = useState<{ id: number; top: number; start: number; bite: number; end: number; dur: number; w: number; mx: number; my: number; fx: number; fy: number } | null>(null)
  const sharkTimers = useRef<number[]>([])
  const [sharkOpen, setSharkOpen] = useState(false)     // gura căscată larg (înainte de mușcătură)
  const [sharkSucking, setSharkSucking] = useState(false)   // peștele e tras în gură
  const [sharkChomp, setSharkChomp] = useState(false)   // falca pocnește, cocoașa coboară
  const [sharkLaugh, setSharkLaugh] = useState(false)   // după înghițire râde
  const [biteLine, setBiteLine] = useState(false)       // ața undiței aruncată spre pește (se rupe la mușcătură)
  const biteRafRef = useRef(0)
  const suckingRef = useRef(false)
  function resetShark() {
    sharkTimers.current.forEach(t => window.clearTimeout(t))
    sharkTimers.current = []
    cancelAnimationFrame(biteRafRef.current)
    suckingRef.current = false
    setSharkApproaching(false); setSharkLeaving(false); setSharkExiting(false)
    setSharkOpen(false); setSharkSucking(false); setSharkChomp(false); setSharkLaugh(false); setBiteLine(false)
  }

  const stageRef = useRef<HTMLDivElement>(null)
  const fitRef = useRef<HTMLDivElement>(null)    // înfășurătorul: ia în layout înălțimea jocului SCALAT
  const sRef = useRef(1)
  const rootRef = useRef<HTMLDivElement>(null)   // jocul în sine, desenat la dimensiunile lui de proiectare
  const [fit, setFit] = useState({ s: 1, h: 0, w: BASE_W }) // s = factorul de scalare (1 = nescalat), h = înălțimea naturală a jocului
  const bucketRef = useRef<HTMLDivElement | null>(null)
  const stageHRef = useRef(STAGE_H)
  const queueRef = useRef<QueueItem[]>([])
  const queuePosRef = useRef(0)
  const scoreRef = useRef(0)
  const correctRef = useRef(0)
  const heartsRef = useRef(10)
  const hintFiredFor = useRef<Set<number>>(new Set())
  const missHandledFor = useRef<Set<number>>(new Set())
  const pausedRef = useRef(false)
  const pullingRef = useRef(false)
  const pendingSpawnRef = useRef<null | (() => void)>(null)
  const timers = useRef<number[]>([])
  const mountedAtRef = useRef(Date.now())   // pentru startDelayMs: amână DOAR primul pește după montare
  const rafRef = useRef<number | null>(null)
  const progressRef = useRef(0)
  const holdUntilRef = useRef(0)
  const swimElRef = useRef<HTMLDivElement | null>(null)
  const pullFishRef = useRef<HTMLDivElement | null>(null)
  const rodARef = useRef<SVGPathElement | null>(null)
  const rodBRef = useRef<SVGPathElement | null>(null)
  const lineRef = useRef<SVGPathElement | null>(null)
  const hookRef = useRef<SVGPathElement | null>(null)
  const foxLookRef = useRef<HTMLDivElement | null>(null)
  useSpringLook(foxLookRef, () => {
    const fishEl = pullFishRef.current ?? swimElRef.current
    if (fishEl) {
      const r = fishEl.getBoundingClientRect()
      if (r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }
    const stage = stageRef.current
    if (!stage) return null
    const sr = stage.getBoundingClientRect()
    return { x: sr.left + FLOAT.x, y: sr.top + FLOAT.y }
  }, { maxRot: 8, maxShift: 4 })

  function later(fn: () => void, ms: number) {
    timers.current.push(window.setTimeout(fn, ms))
  }
  function flashScore() { setScoreFlash(true); later(() => setScoreFlash(false), 400) }

  function spawnAt(pos: number, q: QueueItem[]) {
    const item = q[pos]
    progressRef.current = 0
    setFourthVisible(item.group.kind === 'next')
    const w = pickWord(item.group.lesson)
    setSharkApproaching(false)
    suckingRef.current = false
    setSharkSucking(false); setSharkOpen(false); setBiteLine(false)
    sharkTimers.current.forEach(t => window.clearTimeout(t))
    sharkTimers.current = []
    setFish({
      id: fishSeq++, qi: pos, group: item.group, word: w,
      y: level === 3
        ? stageHRef.current - SAND_H - 82
        : SKY_H + 46 + Math.random() * (stageHRef.current - SKY_H - SAND_H - 92),
      phase: Math.random() * Math.PI * 2, progress: 0, zone: 'blue', state: 'swimming',
      dir: level === 3 ? 1 : (Math.random() < FROM_RIGHT_P ? -1 : 1),
    })
    sayAnnouncement(item.group.lesson, w, level, () => !pausedRef.current)
    holdUntilRef.current = performance.now() + START_HOLD_MS
    setAnnounce(item.group.lesson)
    later(() => setAnnounce(null), ANNOUNCE_BUBBLE_MS)
  }

  function advanceQueue() {
    const nextPos = queuePosRef.current + 1
    queuePosRef.current = nextPos
    if (nextPos >= queueRef.current.length) {
      const rate = correctRef.current / queueRef.current.length
      setFish(null)
      if (!continuous) setDone({ rate, passed: rate >= 0.8 })
      onFinish?.({ level, rate, passed: rate >= 0.8 })
      return
    }
    later(() => {
      const go = () => spawnAt(nextPos, queueRef.current)
      if (pausedRef.current) pendingSpawnRef.current = go
      else go()
    }, NEXT_FISH_DELAY_MS)
  }

  function start() {
    timers.current.forEach(t => window.clearTimeout(t))
    timers.current = []
    resetShark()
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    const q = buildQueue(currentGroup, distractorGroups, nextGroup, continuous)
    queueRef.current = q
    queuePosRef.current = 0
    scoreRef.current = 0
    correctRef.current = 0
    heartsRef.current = 10
    hintFiredFor.current.clear()
    missHandledFor.current.clear()
    pausedRef.current = false
    pullingRef.current = false
    pendingSpawnRef.current = null
    setPaused(false)
    setPull(false)
    setSwallowed(false)
    setQueueLen(q.length)
    setCells(q.map(() => ({ filled: false, lesson: null, bonus: false })))
    setResolved(0)
    setScore(0)
    setHearts(10)
    setDone(null)
    // Tranziția de lansare (overlay): scena, inimile și bara stau gata, dar primul pește (și anunțul vocal)
    // apar abia după `startDelayMs` de la montare. La un restart ulterior, așteptarea a trecut deja → imediat.
    const wait = Math.max(0, startDelayMs - (Date.now() - mountedAtRef.current))
    if (wait > 0) later(() => spawnAt(0, q), wait)
    else spawnAt(0, q)
  }

  // ── Culorile reale din motor: nodurile cuvintelor (ca /learn), accent per cuvânt ──
  // Scalarea pentru desktop: factorul = cât încape în lățimea și înălțimea cardului (max DESKTOP_MAX_SCALE). Transform-ul nu schimbă
  // clientWidth/offsetHeight, deci toate calculele jocului (poziții în px locale) rămân corecte; înfășurătorul primește înălțimea scalată.
  useEffect(() => {
    const card = fitRef.current?.closest('.bulele-overlay-card') as HTMLElement | null
    card?.style.setProperty('--pf-s', String(fit.s))
    return () => { card?.style.removeProperty('--pf-s') }
  }, [fit.s])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1000px) and (pointer: fine)')
    const measure = () => {
      const wrap = fitRef.current, root = rootRef.current
      if (!wrap || !root) return
      const natH = root.offsetHeight
      let sc = 1
      let w = BASE_W
      {
        const card = wrap.closest('.bulele-overlay-card') as HTMLElement | null
        // „chrome” = tot ce e în card în afara jocului, FĂRĂ spațiul suplimentar al titlului care crește cu scara (TITLE_EXTRA)
        const chrome = card ? Math.max(0, card.scrollHeight - wrap.offsetHeight - TITLE_EXTRA * (sRef.current - 1)) : 200
        const availH = window.innerHeight * 0.92 - chrome
        // Potrivire automată pe orice ecran, fără derulare: scara coboară sub 1 când jocul nu încape în înălțime.
        // Pe desktop poate și crește (până la DESKTOP_MAX_SCALE); pe telefon rămâne ≤ 1.
        const maxSc = mq.matches ? DESKTOP_MAX_SCALE : 1
        sc = Math.max(MIN_SCALE, Math.min(maxSc, (availH + TITLE_EXTRA) / (natH + TITLE_EXTRA)))
        // scara e limitată de înălțime → scena se lungește/scurtează (lățime de proiectare = lățimea cardului / scară), ca jocul să umple cardul pe lungime
        if (mq.matches && sc !== 1) w = Math.max(BASE_W, Math.floor(wrap.clientWidth / sc))
      }
      const r = Math.round(sc * 100) / 100
      sRef.current = r
      setFit(f => (f.s === r && f.h === natH && f.w === w ? f : { s: r, h: natH, w }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    if (fitRef.current) ro.observe(fitRef.current)
    if (rootRef.current) ro.observe(rootRef.current)
    window.addEventListener('resize', measure)
    mq.addEventListener?.('change', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); mq.removeEventListener?.('change', measure) }
  }, [])

  useEffect(() => {
    const all = [lesson, ...distractorLessons, ...(nextLesson ? [nextLesson] : [])]
    const accents: Record<string, 'uk' | 'us'> = {}
    for (const l of all) for (const w of l.words) {
      accents[w.text.toLowerCase()] = (w.accent ?? l.accent ?? 'en-US') === 'en-GB' ? 'uk' : 'us'
    }
    const missing = Object.keys(accents).filter(w => !nodesCache.has(w))
    if (missing.length === 0) return
    let cancelled = false
    fetch('/api/words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words: missing, accents }),
    })
      .then(r => r.json())
      .then((data: { results?: Record<string, RenderNode[]> }) => {
        if (cancelled || !data.results) return
        for (const [w, n] of Object.entries(data.results)) nodesCache.set(w, n)
        setNodesVer(v => v + 1)
      })
      .catch(() => { /* rămâne fallback-ul cu reguli /learn */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, nextLesson?.id])

  useEffect(() => {
    const upd = () => {
      const w = stageRef.current?.clientWidth ?? 680
      const small = w < 520
      const h = small ? Math.max(PHONE_MIN_STAGE, Math.min(STAGE_H, window.innerHeight - PHONE_RESERVED)) : STAGE_H
      stageHRef.current = h
      setStageH(h)
      setCompact(small)
    }
    upd()
    window.addEventListener('resize', upd)
    return () => window.removeEventListener('resize', upd)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { start() }, [lesson.id, level])
  useEffect(() => () => {
    timers.current.forEach(t => window.clearTimeout(t))
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
  }, [])

  // ── înotul peștelui curent: rAF cu timp real, poziția scrisă direct pe DOM (fără re-render pe frame) ──
  useEffect(() => {
    if (!fish || fish.state !== 'swimming' || paused || level === 3) return
    const fishId = fish.id
    let raf = 0
    let last = performance.now()
    let pinkSent = fish.zone === 'pink'
    const apply = () => {
      const el = swimElRef.current
      const W = stageRef.current?.clientWidth ?? 680
      if (el) el.style.transform = swimTransform(fish, progressRef.current, W)
    }
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100)   // un tab adormit nu „teleportează” peștele
      last = now
      if (now < holdUntilRef.current) { raf = requestAnimationFrame(tick); return }   // peștele stă pe loc (anunț)
      progressRef.current = Math.min(100, progressRef.current + (100 * dt) / SWIM_MS)
      apply()
      const p = progressRef.current
      if (p >= 100) {
        setFish(prev => (prev && prev.id === fishId ? { ...prev, zone: 'pink', state: 'miss' } : prev))
        return
      }
      if (p >= HINT_AT && !pinkSent) {
        pinkSent = true
        setFish(prev => (prev && prev.id === fishId ? { ...prev, zone: 'pink' } : prev))
      }
      raf = requestAnimationFrame(tick)
    }
    apply()
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fish?.id, paused, fish?.state])

  // ── Nivelul 3: peștele apare în centru, stă 3,5 s; apoi rechinul trece pe lângă el și, în 3 s, ajunge la
  //    literele-țintă (cele subțiri care oscilează) și le fură; peștele rămâne fără ele și dispare. ──
  useEffect(() => {
    if (level !== 3 || !fish || fish.state !== 'swimming' || paused) return
    const fishId = fish.id
    const startShark = window.setTimeout(() => {
      const W = stageRef.current?.clientWidth ?? 680
      const sz = sharkSize(W)
      const fx = W / 2, fy = fish.y                                   // peștele (nivelul 3) stă în centru
      const fw = fishWidthFor(buildLabel(fish.group.lesson, level, fish.word, true).len)
      const biteX = fx + (fish.dir ?? 1) * 0.25 * fw - sz.mx             // gura rechinului ajunge peste capul peștelui
      const spec = { id: fishId, top: fy - sz.my, start: W + 10, bite: biteX, end: -sz.w - 20, dur: 3000, w: sz.w, mx: sz.mx, my: sz.my, fx, fy }
      setSharkSpec(spec)
      setSharkApproaching(true)
      const T = (fn: () => void, ms: number) => { sharkTimers.current.push(window.setTimeout(fn, ms)) }
      // 1) în ultima parte a apropierii: gura se căscă, vulpea aruncă ața spre pește
      T(() => { setSharkOpen(true); setBiteLine(true); runBiteLine(spec, fish.dir ?? 1, mouthDist(fw)) }, SHARK_ARM_MS)
      // 2) rechinul ajunge: peștele e tras în gură
      T(() => { suckingRef.current = true; setSharkSucking(true) }, 3000)
      // 3) pocnește falca: peștele a dispărut, ața se rupe, cocoașa coboară pe burtă
      T(() => {
        setFish(prev => prev && prev.id === fishId && prev.state === 'swimming' ? { ...prev, state: 'miss' } : prev)
        setSharkApproaching(false); setSharkLeaving(true); setSharkOpen(false); setSharkChomp(true)
      }, 3000 + SHARK_SUCK_MS)
      // 4) după înghițire râde
      T(() => { setSharkLaugh(true); evilLaugh() }, 3000 + SHARK_SUCK_MS + SHARK_CHOMP_MS)
    }, 3500)
    sharkTimers.current.push(startShark)
    return () => {
      window.clearTimeout(startShark)
      sharkTimers.current.forEach(t => window.clearTimeout(t))
      sharkTimers.current = []
    }
  }, [level, fish?.id, paused])

  // ── indiciu (zona roz) și scăpare ──
  useEffect(() => {
    if (!fish) return
    if (fish.zone === 'pink' && !hintFiredFor.current.has(fish.id)) {
      hintFiredFor.current.add(fish.id)
      sayAnnouncement(fish.group.lesson, fish.word, level, () => !pausedRef.current)
      holdUntilRef.current = performance.now() + HINT_HOLD_MS
      setHintGroup(fish.group)
      setAnnounce(fish.group.lesson)
      later(() => { setHintGroup(null); setAnnounce(null) }, HINT_HOLD_MS)
    }
    if (fish.state === 'miss' && !missHandledFor.current.has(fish.id)) {
      missHandledFor.current.add(fish.id)
      setResolved(r => r + 1)
      scoreRef.current -= 1
      setScore(scoreRef.current)
      flashScore()
      setFourthVisible(false)
      if (level === 3) {
        // Rechinul stă pe loc și râde cât peștele se stinge (1,5 s), apoi pleacă (1,1 s);
        // abia după aceea intră lateral următorul pește.
        later(() => { setFish(null); setSharkExiting(true) }, SHARK_STAY_MS - SHARK_SUCK_MS)
        later(() => advanceQueue(), SHARK_STAY_MS - SHARK_SUCK_MS + SHARK_EXIT_MS - NEXT_FISH_DELAY_MS)
      } else {
        later(() => { setFish(null); advanceQueue() }, 650)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fish])

  // ── rechinul atacă: vulpea aruncă ața spre pește; când falca pocnește, ața se rupe (rod revine, firul cade moale) ──
  function runBiteLine(spec: { fx: number; fy: number; bite: number; top: number; mx: number; my: number }, dir: 1 | -1, MOUTH: number) {
    cancelAnimationFrame(biteRafRef.current)
    const t0 = performance.now()
    const CAST = 450
    const ARRIVE = 3000 - SHARK_ARM_MS            // momentul sosirii rechinului, față de t0
    const SNAP = ARRIVE + SHARK_SUCK_MS            // pocnetul
    const mx = spec.bite + spec.mx, my = spec.top + spec.my   // gura rechinului, în px de scenă
    const mouthPos = (e: number) => {              // gura peștelui: se micșorează și intră în gura rechinului
      const cx = lerp(spec.fx, mx, e), cy = lerp(spec.fy, my, e)
      const sc = lerp(1, 0.3, e)
      return { x: cx + MOUTH * dir * sc, y: cy }
    }
    const step = (now: number) => {
      const el = now - t0
      const ln = lineRef.current, hk = hookRef.current, wm = wormRef.current
      if (!ln || !hk) { biteRafRef.current = requestAnimationFrame(step); return }
      if (wm) wm.style.display = 'none'
      const e = el < ARRIVE ? 0 : ease(Math.min((el - ARRIVE) / SHARK_SUCK_MS, 1))
      let bend = 0.3, lx: number, ly: number, snapped = false
      const m = mouthPos(e)
      if (el < CAST) {                              // aruncare: firul moale ajunge la gura peștelui
        const c = ease(el / CAST)
        const tip0 = rodGeom(0).tip
        lx = lerp(tip0.x, m.x, c); ly = lerp(tip0.y, m.y, c); bend = 0.3 * c
      } else if (el < SNAP) {                       // firul se întinde pe măsură ce rechinul trage peștele
        lx = m.x; ly = m.y
        const pull = Math.max(0, (el - ARRIVE) / SHARK_SUCK_MS)
        bend = 0.3 + 0.7 * ease(Math.min(pull, 1))
      } else { snapped = true; lx = m.x; ly = m.y }
      if (!snapped) {
        const rg = rodGeom(bend)
        rodARef.current?.setAttribute('d', rg.d); rodBRef.current?.setAttribute('d', rg.d)
        ln.style.display = hk.style.display = ''
        ln.style.opacity = '1'
        ln.setAttribute('d', el >= CAST
          ? `M${rg.tip.x} ${rg.tip.y.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)}`
          : `M${rg.tip.x} ${rg.tip.y.toFixed(1)} Q${((rg.tip.x + lx) / 2).toFixed(1)} ${((rg.tip.y + ly) / 2 + 18).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}`)
        hk.setAttribute('d', `M${lx.toFixed(1)} ${ly.toFixed(1)} v5 q0 6 -6 5`)
        hk.style.opacity = '1'
      } else {
        // ața se rupe: vârful undiței revine cu un bici (depășește poziția de repaus și oscilează), firul cade moale și se stinge
        const k = Math.min((el - SNAP) / 900, 1)
        const rb = Math.max(0, 1 - ease(Math.min(k * 3, 1))) + Math.sin(k * 26) * 0.35 * Math.exp(-k * 5) * (k < 1 ? 1 : 0)
        const rg = rodGeom(rb)
        rodARef.current?.setAttribute('d', rg.d); rodBRef.current?.setAttribute('d', rg.d)
        const dx = rg.tip.x, dy = rg.tip.y
        const fall = ease(Math.min(k * 1.6, 1))
        const ex = lerp(lx, dx - 14, fall), ey = lerp(ly, dy + 58, fall)   // capătul firului rupt cade sub vârf
        ln.style.display = ''
        ln.setAttribute('d', `M${dx} ${dy.toFixed(1)} Q${(dx + (ex - dx) * 0.2 - 6).toFixed(1)} ${(dy + (ey - dy) * 0.7).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`)
        ln.style.opacity = String(Math.max(0, 1 - Math.max(0, k - 0.55) / 0.45))
        hk.style.display = 'none'   // cârligul a rămas în gura rechinului
      }
      if (el < SNAP + 950) biteRafRef.current = requestAnimationFrame(step)
      else { setBiteLine(false); ln.style.opacity = '1' }
    }
    biteRafRef.current = requestAnimationFrame(step)
  }

  // ── tragerea peștelui: undița aruncă, peștele e ridicat, cade cu capul în taz ──
  function startPull(f: LiveFish) {
    const stage = stageRef.current
    const bucketEl = bucketRef.current
    if (!stage || !bucketEl) { finishPull(f); return }
    const W = stage.clientWidth
    const p0 = progressRef.current
    const dir: 1 | -1 = f.dir ?? 1   // ?? 1: protecție pentru peștii creați înainte de un hot-reload
    const start = level === 3
      ? { x: W / 2, y: f.y }
      : { x: fishX(p0, W, dir), y: fishY(f, p0) }
    const sr = stage.getBoundingClientRect()
    const cr = bucketEl.getBoundingClientRect()
    const cx0 = cr.left - sr.left + cr.width / 2
    const rimY = cr.top - sr.top + BUCKET.rim
    const bk = BUCKET_SCALE / 0.6              // coșul e mai mic decât tazul de odinioară (scara 0.6): peștele coboară proporțional
    const above  = { x: cx0, y: rimY - 8 * bk }   // deasupra buzei coșului, cu capul în jos
    const inside = { x: cx0, y: rimY + 16 * bk }  // înăuntru (acoperit de peretele coșului)
    const DROP = (Math.PI / 2) * dir          // cap în jos (peștele păstrează sensul: fără întoarcere în oglindă)
    const endScale = 0.3 * bk
    const t0 = performance.now()
    pullingRef.current = true
    setPull(true)
    setSwallowed(false)
    let swallowFired = false
    // s = sensul peștelui (1 = cu botul spre dreapta, -1 = spre stânga); rămâne același pe tot parcursul prinderii
    const MOUTH = mouthDist(fishWidthFor(buildLabel(f.group.lesson, level, f.word, true).len))
    const mouthOf = (x: number, y: number, rot: number, s = 1) => ({ x: x + Math.cos(rot) * MOUTH * s, y: y + Math.sin(rot) * MOUTH * s })
    const step = (now: number) => {
      // timeline: [0..CAST] aruncare · [..+HOLD] prins de buză, nemișcat în apă, se leagănă ·
      //           [..TOTAL] zbor DIRECT în taz, din locul unde a stat (fără ridicare intermediară la undiță)
      const el = now - t0
      const flyAt = CAST_MS + HOLD_MS
      if (!swallowFired && el >= CAST_MS) { swallowFired = true; setSwallowed(true) }   // cârligul a ajuns în gură: o închide și înghite
      // După prindere NU se mai rostește sunetul antrenat (doar la apariția peștelui, la indiciu și la ajutor).
      // legănare ca un pendul: pornește din 0 și revine la 0 la sfârșitul pauzei (fără salt)
      const hp = Math.min(Math.max((el - CAST_MS) / HOLD_MS, 0), 1)
      const sway = Math.sin(Math.PI * hp) * Math.sin(2 * Math.PI * SWAY_CYCLES * hp)
      let fx = start.x, fy = start.y, rot = 0, scale = 1, line = true, taut = false, bend = 0, flip: number = dir
      let m = mouthOf(fx, fy, 0, flip), lx = TIP.x, ly = TIP.y
      if (el < CAST_MS) {                   // aruncare: firul (moale) ajunge la gura peștelui
        const e = ease(el / CAST_MS)
        lx = lerp(TIP.x, m.x, e); ly = lerp(TIP.y, m.y, e); bend = 0.3 * e
      } else if (el < flyAt) {             // cârligul e în buză: peștele stă în apă și se leagănă, firul întins
        fx = start.x; rot = 0
        m = mouthOf(fx, fy, rot, dir); lx = m.x; ly = m.y; taut = true; bend = 0.3
      } else {                              // zboară deasupra tazului și cade în el; firul se vede, apoi se strânge înapoi la lansetă
        const k = Math.min((el - flyAt) / FLY_MS, 1)
        bend = k < 0.3 ? lerp(0.3, 1, ease(k / 0.3)) : 1 - ease((k - 0.3) / 0.7)   // vârful undiței se încordează și revine
        if (k < 0.65) {                     // arc direct din apă spre buza tazului, întorcându-se cu capul în jos
          const e = ease(k / 0.65)
          const cx = (start.x + above.x) / 2, cy = Math.min(start.y, above.y) - 30
          const a = 1 - e
          fx = a * a * start.x + 2 * a * e * cx + e * e * above.x
          fy = a * a * start.y + 2 * a * e * cy + e * e * above.y
          rot = lerp(0, DROP, e)
          scale = lerp(1, endScale, e)
          m = mouthOf(fx, fy, rot, dir); lx = m.x; ly = m.y; taut = true   // firul rămâne întins între lansetă și gura peștelui
        } else {                            // cade în taz; de aici peretele tazului îl acoperă (se văd doar cozile)
          const e = ease((k - 0.65) / 0.35)
          fx = above.x; fy = lerp(above.y, inside.y, e)
          rot = DROP; scale = endScale
          if (pullFishRef.current) pullFishRef.current.style.zIndex = '1'
          // cârligul se eliberează: capătul firului revine rapid la vârful lansetei, peștele cade în taz
          const m0 = mouthOf(above.x, above.y, DROP, dir)
          const r = ease(Math.min((k - 0.65) / 0.2, 1))
          const tipNow = rodGeom(bend).tip
          lx = lerp(m0.x, tipNow.x, r); ly = lerp(m0.y, tipNow.y, r); taut = false
          if (r >= 1) line = false
        }
      }
      // totul direct pe DOM, fără setState pe frame
      const pf = pullFishRef.current
      if (pf) { pf.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(1)}px, 0) translate(-50%,-50%) rotate(${rot.toFixed(3)}rad) scale(${scale.toFixed(3)})`; pf.style.setProperty('--flip', flip.toFixed(3)) }
      const rg = rodGeom(bend)
      rodARef.current?.setAttribute('d', rg.d)
      rodBRef.current?.setAttribute('d', rg.d)
      const ln = lineRef.current, hk = hookRef.current
      if (ln && hk) {
        ln.style.display = hk.style.display = line ? '' : 'none'
        if (line) {
          ln.setAttribute('d', taut
            ? `M${rg.tip.x} ${rg.tip.y.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)}`
            : `M${rg.tip.x} ${rg.tip.y.toFixed(1)} Q${((rg.tip.x + lx) / 2).toFixed(1)} ${((rg.tip.y + ly) / 2 + 18).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}`)
          hk.setAttribute('d', `M${lx.toFixed(1)} ${ly.toFixed(1)} v5 q0 6 -6 5`)
        }
      }
      const wm = wormRef.current
      if (wm) {   // viermele atârnă de cârlig până la înghițire
        if (line && el < CAST_MS) { wm.style.display = ''; wm.setAttribute('d', `M${(lx - 6).toFixed(1)} ${(ly + 10).toFixed(1)} q-3 -5 -6 0 t-6 0 t-6 0`) }
        else wm.style.display = 'none'
      }
      if (el < PULL_TOTAL_MS) rafRef.current = requestAnimationFrame(step)
      else finishPull(f)
    }
    rafRef.current = requestAnimationFrame(step)
  }

  function finishPull(f: LiveFish) {
    pullingRef.current = false
    setPull(false)
    setSwallowed(false)
    setFish(null)
    setCells(prev => prev.map((c, i) => i === f.qi
      ? { filled: true, lesson: f.group.lesson, bonus: f.group.kind === 'next' }
      : c))
    setCheer(true)
    later(() => setCheer(false), 650)
    advanceQueue()
  }

  function handlePress(group: Group) {
    if (!fish || fish.state !== 'swimming' || pausedRef.current || suckingRef.current) return
    if (!sameSound(group.lesson, fish.group.lesson)) {
      scoreRef.current -= 1
      setScore(scoreRef.current)
      flashScore()
      playBuzzer()                       // peștele rămâne pe loc; butonul protestează
      navigator.vibrate?.(180)
      setBuzzId(group.lesson.id)
      later(() => setBuzzId(null), 450)
      return
    }
    if (suckingRef.current) return   // peștele e deja în gura rechinului
    resetShark()
    scoreRef.current += fish.group.kind === 'next' ? 2 : 1
    setScore(scoreRef.current)
    correctRef.current += 1
    setResolved(r => r + 1)
    setFish({ ...fish, state: 'hooked' })
    setFourthVisible(false)
    flashScore()
    startPull(fish)
  }

  function useHelp() {
    if (!fish || fish.state !== 'swimming' || pausedRef.current || heartsRef.current <= 0) return
    heartsRef.current -= 1
    setHearts(heartsRef.current)
    // Ajutorul păstrează mesajul standard al vulpii: simbolul lecției + pronunția lui.
    speakWord(ttsWordFor(fish.group.lesson), { accent: fish.group.lesson.accent ?? 'en-US' })
    setHelpMessage(null)
    setAnnounce(fish.group.lesson)
    later(() => {
      setAnnounce(null)
    }, 1400)
  }

  // eșec (< 80%): oval „TRY AGAIN” 2 secunde, apoi nivelul reîncepe singur
  const startRef = useRef(start)
  startRef.current = start
  useEffect(() => {
    if (!done || done.passed) return
    const t = window.setTimeout(() => startRef.current(), TRY_AGAIN_MS)
    return () => window.clearTimeout(t)
  }, [done])

  function togglePause() {
    if (pullingRef.current || done) return
    if (!pausedRef.current) {
      pausedRef.current = true
      setPaused(true)
      window.speechSynthesis?.cancel()
    } else {
      pausedRef.current = false
      setPaused(false)
      const p = pendingSpawnRef.current
      pendingSpawnRef.current = null
      if (p) p()
    }
  }

  const pb: React.CSSProperties = compact ? { ...pillBtn, padding: '10px 16px', fontSize: 14 } : pillBtn
  const pbBar: React.CSSProperties = compact ? { ...pillBtn, padding: '8px 12px', fontSize: 13 } : pillBtn
  const ansSize = compact ? 76 : 68
  const visibleGroups = fourthVisible && nextGroup
    ? [currentGroup, ...distractorGroups, nextGroup]
    : [currentGroup, ...distractorGroups]

  const pink = fish?.zone === 'pink' && fish.state === 'swimming'
  const waterBg = pink
    ? 'linear-gradient(#fdeef4, #f8d9e5 55%, #f2c3d6)'
    : 'linear-gradient(#eaf4fb, #cfe6f3 55%, #b4d8ec)'
  const waterTop = pink ? '#fdeef4' : '#eaf4fb'   // culoarea de sus a apei (pentru creasta valurilor)

  // La pescuit vulpea rămâne așezată; nu folosim ciclul idle (care include
  // cadre de alergare), iar mișcarea undiței/privirea sunt animate separat.
  const mascotState: FoxMotionState = done
    ? (done.passed ? 'cheering' : 'sitting')
    : paused ? 'sleeping'
      : pull ? (swallowed ? 'rubbing' : 'sitting')
        : cheer ? 'clapping'
          : helpMessage || pink ? 'pointing' : 'sitting'

  // NEXT: fundal alb, litere și chenar în culoarea simbolului care urmează (tricolor → benzi, ca la butoanele de răspuns)
  const nextLes = nextLesson ?? lesson
  const nextBands = bandsFor(nextLes.id)
  const nextColor = bodyColorFor(nextLes)
  const nextBtnStyle: React.CSSProperties = {
    ...pbBar, fontWeight: 900, letterSpacing: 0.6, padding: '5px 9px', fontSize: 8.75, lineHeight: 1, borderRadius: 7.5,
    color: nextColor, borderWidth: 1.9, borderStyle: 'solid',
    ...(nextBands
      ? { borderColor: 'transparent', background: `linear-gradient(#fff, #fff) padding-box, ${bandsCssVertical(nextBands)} border-box` }
      : { borderColor: nextColor, background: '#fff' }),
  }

  return (
    <div ref={fitRef} className="pf-fit" style={fit.s !== 1 ? { height: fit.h * fit.s } : undefined}>
    <div
      ref={rootRef}
      className="pf-root"
      style={{
        maxWidth: fit.w, margin: '0 auto', fontFamily: 'inherit',
        ...(fit.s !== 1 ? { transform: `scale(${fit.s})`, transformOrigin: 'top center' } : null),
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 6 : 10, marginBottom: compact ? 6 : 10, flexWrap: compact ? 'nowrap' : 'wrap' }}>
        <span style={{ fontSize: 13, color: '#a03060', whiteSpace: 'nowrap' }}>💗 {hearts}</span>
        {helpMessage && !compact && (
          <span style={{ background: '#fff', border: '1px solid #ddd', borderRadius: 8, padding: '2px 8px', fontSize: 13, fontWeight: 700 }}>
            {helpMessage && ringify(helpMessage)}
          </span>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', whiteSpace: 'nowrap' }}>
          {onExit && (
            <button
              type="button"
              aria-label="Next"
              onClick={() => { window.speechSynthesis?.cancel(); onExit() }}
              style={nextBtnStyle}
            >
              {nextBands ? <span style={tricolorLetterStyle(2, nextBands === TRICOLOR_BANDS ? 0.8 : 1, nextBands)}>NEXT</span> : 'NEXT'}
            </button>
          )}
        </div>
      </div>

      <div
        ref={stageRef}
        onClick={(e) => { if (done || (e.target as HTMLElement).closest('.pf-sign')) return; togglePause() }}
        style={{ position: 'relative', height: stageH, borderRadius: 14, overflow: 'hidden', background: '#f4f9fc' }}
      >
        {/* indiciul „Ajută-mă” pe telefon: peste scenă, ca să nu lărgească bara de sus */}
        {helpMessage && compact && (
          <div style={{ position: 'absolute', left: '50%', top: 8, transform: 'translateX(-50%)', zIndex: 5, background: '#fff', border: '1px solid #ddd', borderRadius: 8, padding: '2px 10px', fontSize: 15, fontWeight: 700 }}>
            {helpMessage && ringify(helpMessage)}
          </div>
        )}
        {/* apa */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: SKY_H, bottom: 0, background: waterBg, transition: 'background 400ms' }} />
        {/* adâncime: apa se întunecă ușor spre fund */}
        <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: SKY_H, bottom: 0, pointerEvents: 'none', background: 'linear-gradient(transparent 45%, rgba(40,110,150,.16))' }} />
        {/* particule în suspensie (plancton) care plutesc lent */}
        <div className="pf-motes" aria-hidden="true" style={{ top: SKY_H + 8, bottom: SAND_H }}>
          {[[8,22,3,0],[19,64,2,-3],[31,38,2,-6],[44,78,3,-2],[57,18,2,-8],[66,52,3,-5],[78,30,2,-1],[88,70,2,-7],[95,44,3,-4]].map(([l,tp,s,d], i) => (
            <span key={i} style={{ left: `${l}%`, top: `${tp}%`, width: s, height: s, animationDelay: `${d}s` }} />
          ))}
        </div>
        {/* raze de lumină care se mișcă lent prin apă */}
        <div className="pf-rays" aria-hidden="true" style={{ top: SKY_H, bottom: SAND_H }} />
        {/* suprafața: valuri care se deplasează lent în direcții opuse */}
        <svg aria-hidden="true" width="100%" height="10" style={{ position: 'absolute', left: 0, top: SKY_H - 6, pointerEvents: 'none' }}>
          <defs>
            <pattern id="pf-wave-back" patternUnits="userSpaceOnUse" width="110" height="10">
              <path d="M0 6 Q27 2 55 6 T110 6 V10 H0 Z" fill={waterTop} fillOpacity=".75" style={{ transition: 'fill 400ms' }} />
              <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="-110 0" dur="9s" repeatCount="indefinite" />
            </pattern>
            <pattern id="pf-wave-front" patternUnits="userSpaceOnUse" width="80" height="10">
              <path d="M0 6 Q20 1 40 6 T80 6 V10 H0 Z" fill={waterTop} style={{ transition: 'fill 400ms' }} />
              <path d="M0 6 Q20 1 40 6 T80 6" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1.5" />
              <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="80 0" dur="6s" repeatCount="indefinite" />
            </pattern>
          </defs>
          <rect width="100%" height="10" fill="url(#pf-wave-back)" />
          <rect width="100%" height="10" fill="url(#pf-wave-front)" />
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: SAND_H, background: 'linear-gradient(#e8cf8f,#d4b56b)' }} />
        {/* reflexii de lumină (caustice) pe fund */}
        <div className="pf-caustic" aria-hidden="true" style={{ bottom: SAND_H - 6 }} />
        {/* nisip cu margine ondulată și granulație */}
        <svg aria-hidden="true" width="100%" height={SAND_H + 8} style={{ position: 'absolute', left: 0, bottom: 0, pointerEvents: 'none' }}>
          <defs>
            <linearGradient id="pf-sand-g" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2={SAND_H + 8}>
              <stop offset="0" stopColor="#ecd698" /><stop offset="1" stopColor="#d2b366" />
            </linearGradient>
            <pattern id="pf-sand" patternUnits="userSpaceOnUse" width="140" height={SAND_H + 8}>
              <path d={`M0 6 Q35 1 70 6 T140 6 V${SAND_H + 8} H0 Z`} fill="url(#pf-sand-g)" />
              {[[12,12],[33,17],[52,10],[74,15],[96,11],[118,18],[131,9],[22,20],[63,21],[104,21]].map(([x,y], i) => (
                <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.4 : 1} fill={i % 2 ? '#bd9a4c' : '#f6e8b8'} opacity=".7" />
              ))}
            </pattern>
          </defs>
          <rect width="100%" height={SAND_H + 8} fill="url(#pf-sand)" />
        </svg>
        {/* stânci și pietricele (decor) */}
        {[{ l: '13%', w: 38, h: 22 }, { l: '57%', w: 30, h: 16 }, { l: '86%', w: 42, h: 24 }].map((r, i) => (
          <div key={i} aria-hidden="true" style={{ position: 'absolute', left: r.l, bottom: SAND_H - 8, width: r.w, height: r.h, pointerEvents: 'none',
            borderRadius: '55% 45% 30% 30% / 70% 65% 30% 30%', background: 'linear-gradient(160deg,#a9b4bd,#6f7d89)', boxShadow: 'inset -4px -3px 0 rgba(0,0,0,.12), inset 3px 2px 0 rgba(255,255,255,.25)' }}>
            <span style={{ position: 'absolute', left: '12%', bottom: 0, width: '45%', height: '28%', borderRadius: '50% 50% 0 0', background: 'rgba(96,170,120,.75)' }} />
          </div>
        ))}
        {[{ l: '25%', s: 8 }, { l: '27.5%', s: 5 }, { l: '44%', s: 7 }, { l: '67%', s: 6 }, { l: '70%', s: 9 }, { l: '78%', s: 5 }].map((r, i) => (
          <div key={i} aria-hidden="true" style={{ position: 'absolute', left: r.l, bottom: SAND_H - 5, width: r.s, height: r.s * 0.65, pointerEvents: 'none',
            borderRadius: '50%', background: i % 2 ? '#b9a98f' : '#9aa6ae', boxShadow: 'inset -1px -1px 0 rgba(0,0,0,.15)' }} />
        ))}
        <div className="pf-bubbles" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /></div>
        {/* alge pe fund (decor, în spatele peștilor) */}
        {[{ l: '34%', h: 40, d: '0s' }, { l: '71%', h: 52, d: '-1.3s' }, { l: '93%', h: 36, d: '-2.1s' }].map((w, i) => (
          <svg key={i} className="pf-weed" aria-hidden="true" width="22" height={w.h} viewBox="0 0 22 52" preserveAspectRatio="none"
            style={{ left: w.l, bottom: SAND_H - 3, height: w.h, animationDelay: w.d }}>
            <path d="M11 52 C3 40 19 32 11 22 C5 14 15 8 11 0" fill="none" stroke="#6fb592" strokeWidth="4" strokeLinecap="round" opacity=".85" />
            <path d="M6 52 C0 44 8 38 4 30" fill="none" stroke="#86c8a4" strokeWidth="3" strokeLinecap="round" opacity=".8" />
          </svg>
        ))}

        {/* pontonul */}
        <div style={{ position: 'absolute', left: 0, top: SKY_H - 10, width: FOX_LEFT + 156, height: 12, background: 'repeating-linear-gradient(90deg,#b88a55 0 22px,#a77a47 22px 24px)', borderRadius: '0 0 6px 0' }} />
        <div style={{ position: 'absolute', left: FOX_LEFT + 136, top: SKY_H + 2, width: 8, height: 40, background: '#8a6238' }} />
        {/* tăblița „HELP": atârnată chiar sub ponton, sub vulpe; preia rolul butonului „Ajută-mă" */}
        <HelpSign
          onClick={useHelp}
          disabled={hearts <= 0 || paused}
          style={{ left: FOX_LEFT + FOX_SIZE / 2 - HELP_SIGN_W / 2, top: SKY_H + 2, zIndex: 1 }}
        />
        {/* vulpea (singura de pe ecran) */}
        <div className="pf-fox" style={{ position: 'absolute', left: FOX_LEFT, top: SKY_H - 10 - FOX_SIZE + 6 }}>
          <div ref={foxLookRef} style={{ transformOrigin: '42% 78%' }}>
            <FoxMotion state={mascotState} action={done?.passed ? 'celebrating' : undefined} size={FOX_SIZE} />
          </div>
        </div>
        {/* bula comics cu simbolul rostit de vulpe; chenarul are culoarea simbolului (negru la consoane) */}
        {announce && !paused && !done && (() => {
          const sv = gameSymbolView(announce)
          const border = sv.tricolor ? (sv.bands ?? TRICOLOR_BANDS)[1] : sv.whiteOutlined ? '#000' : sv.color
          // simbol tricolor → chenar tricolor (aceleași 3 benzi ca simbolul); border-radius se păstrează prin straturi de fundal
          const triGrad = sv.tricolor ? bandsCssVertical(sv.bands ?? TRICOLOR_BANDS) : null
          return (
            <div style={{
              position: 'absolute', left: FOX_LEFT + FOX_SIZE + 2, top: SKY_H - FOX_SIZE - 16, zIndex: 5,
              ...(triGrad
                ? { background: `linear-gradient(#fff, #fff) padding-box, ${triGrad} border-box`, border: '3px solid transparent' }
                : { background: '#fff', border: `3px solid ${border}` }),
              borderRadius: 14, padding: '2px 12px',
              fontSize: 26, fontWeight: 800, fontStyle: 'italic', boxShadow: '2px 3px 0 rgba(0,0,0,.15)',
            }}>
              <span style={sv.tricolor ? tricolorLetterStyle(6, 1, sv.bands) : sv.whiteOutlined ? WHITE_OUTLINED_TEXT_STYLE : { color: sv.color }}>{ringify(sv.text)}</span>
              {helpMessage && <div style={{ marginTop: 5, maxWidth: 260, width: 'max-content', fontSize: 13, lineHeight: 1.3, fontStyle: 'normal', fontWeight: 600, color: '#333', whiteSpace: 'normal' }}>{helpMessage}</div>}
              {triGrad
                ? <span aria-hidden="true" style={{ position: 'absolute', left: -11, bottom: 6, width: 11, height: 14, background: triGrad, clipPath: 'polygon(100% 0, 0 50%, 100% 100%)' }} />
                : <span aria-hidden="true" style={{ position: 'absolute', left: -9, bottom: 6, width: 0, height: 0, borderTop: '7px solid transparent', borderBottom: '7px solid transparent', borderRight: `10px solid ${border}` }} />}
            </div>
          )
        })()}

        {/* tazul cu pești: se văd doar cozile; pe taz scrie câți pești s-au prins */}
        <div
          ref={bucketRef}
          style={{ position: 'absolute', left: BUCKET.left, top: BUCKET.top, width: BUCKET.w, height: BUCKET.h, zIndex: 2, pointerEvents: 'none' }}
          aria-label={`${caughtCount} pești prinși`}
        >
          <svg width={BUCKET.w} height={BUCKET.h} viewBox={`0 0 ${BUCKET_VB.w} ${BUCKET_VB.h}`} style={{ overflow: 'visible', display: 'block' }}>
            <defs>
              {(['ou', 'wa'] as const).map(id => {
                const b = bandsFor(id)!
                return (
                  <linearGradient key={id} id={`${bucketId}-${id}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={b[0]} /><stop offset="33%" stopColor={b[0]} />
                    <stop offset="33%" stopColor={b[1]} /><stop offset="66%" stopColor={b[1]} />
                    <stop offset="66%" stopColor={b[2]} /><stop offset="100%" stopColor={b[2]} />
                  </linearGradient>
                )
              })}
            </defs>
            {/* cozile (poziție/înclinare fixe per pește: nu sar când se adaugă altele) */}
            {cells.map((c, i) => {
              if (!c.filled || !c.lesson) return null
              if (cells.slice(i + 1).filter(k => k.filled && k.lesson).length >= 6) return null   // doar ultimele 6 cozi
              const x = 22 + ((i * 37) % 61)
              const ang = ((i * 53) % 51) - 25
              const sc = (0.9 + ((i * 17) % 5) / 20) * 1.3   // cozi la 130%
              return (
                <g key={i} transform={`translate(${x} ${BUCKET_VB.rim + 6}) rotate(${ang}) scale(${sc})`}>
                  <path
                    className="pf-tailpop"
                    d="M-3 4 L-10 -22 Q0 -15 10 -22 L3 4 Z"
                    fill={bandsFor(c.lesson.id) ? `url(#${bucketId}-${c.lesson.id})` : bodyColorFor(c.lesson)}
                    stroke="#1a1006" strokeWidth="2" strokeLinejoin="round"
                  />
                </g>
              )
            })}
            {/* coșul de lemn (acoperă corpurile peștilor): doage, cercuri de fier, buză */}
            <WoodBucket />
            <text
              x="52" y="85" textAnchor="middle" fontSize="40" fontWeight="800" fill="#fff3c8"
              stroke="#3a2410" strokeWidth="6" strokeLinejoin="round" paintOrder="stroke"
              style={{ fontFamily: '"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive, sans-serif' }}
            >
              {caughtCount}
            </text>
          </svg>
        </div>

        {/* undița este prinsă în lăbuța din față; mânerul și palma se mișcă împreună la fiecare tras */}
        {(() => {
          const rg = rodGeom(0)
          const tip = rg.tip
          return (
            <svg
              width="100%"
              height={stageH}
              className={pull || biteLine ? undefined : 'pf-rod-rest'}
              style={{
                position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3,
                transformBox: 'view-box',
                transformOrigin: `${ROD_BASE.x}px ${ROD_BASE.y}px`,
              }}
              aria-hidden="true"
            >
              {/* mânerul pornește din lăbuță; mulineta rămâne sub palmă */ }
              <line x1={ROD_BASE.x - 8} y1={ROD_BASE.y + 7} x2={ROD_BASE.x + 5} y2={ROD_BASE.y - 1} stroke="#3d2a18" strokeWidth="7" strokeLinecap="round" />
              <circle cx={ROD_BASE.x - 1} cy={ROD_BASE.y + 10} r="4.5" fill="#9aa3ab" stroke="#4a5158" strokeWidth="1.3" />
              <path ref={rodARef} d={rg.d} fill="none" stroke="#6b4a2b" strokeWidth="4" strokeLinecap="round" />
              <path ref={rodBRef} d={rg.d} fill="none" stroke="#d2a86e" strokeWidth="1.4" strokeLinecap="round" />
              {pull || biteLine ? (
                <>
                  <path ref={lineRef} d={`M${tip.x} ${tip.y}`} fill="none" stroke="#555" strokeWidth="1.1" />
                  <path ref={hookRef} d={`M${tip.x} ${tip.y}`} fill="none" stroke="#777" strokeWidth="1.5" strokeLinecap="round" />
                  <path ref={wormRef} d={`M${tip.x} ${tip.y}`} fill="none" stroke="#e07a8a" strokeWidth="2.8" strokeLinecap="round" />
                </>
              ) : (
                <g className="pf-sway" style={{ transformOrigin: `${tip.x}px ${tip.y}px` }}>
                  <path d={`M${tip.x} ${tip.y} Q${tip.x + 12} ${(tip.y + FLOAT.y) / 2 - 6} ${FLOAT.x} ${FLOAT.y - 8}`} fill="none" stroke="#555" strokeWidth="1.1" />
                  <g className="pf-float">
                    <path d={`M${FLOAT.x - 4.5} ${FLOAT.y} a4.5 4.5 0 0 1 9 0 z`} fill="#e03131" stroke="#333" strokeWidth="0.8" />
                    <path d={`M${FLOAT.x - 4.5} ${FLOAT.y} a4.5 4.5 0 0 0 9 0 z`} fill="#fff" stroke="#333" strokeWidth="0.8" />
                    <line x1={FLOAT.x} y1={FLOAT.y - 9} x2={FLOAT.x} y2={FLOAT.y - 5} stroke="#333" strokeWidth="1" />
                  </g>
                  <line x1={FLOAT.x} y1={FLOAT.y + 4} x2={FLOAT.x} y2={FLOAT.y + 52} stroke="#666" strokeWidth="0.9" />
                  <path d={`M${FLOAT.x} ${FLOAT.y + 52} v4 q0 6 -6 5`} fill="none" stroke="#777" strokeWidth="1.5" strokeLinecap="round" />
                  <path d={`M${FLOAT.x - 7} ${FLOAT.y + 60} q3 -4 6 0 q3 4 5 -1`} fill="none" stroke="#e58aa0" strokeWidth="2.2" strokeLinecap="round" />
                  <ellipse className="pf-ripple" cx={FLOAT.x} cy={FLOAT.y + 1} rx="7" ry="2" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1" />
                  <ellipse className="pf-ripple pf-ripple2" cx={FLOAT.x} cy={FLOAT.y + 1} rx="7" ry="2" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1" />
                </g>
              )}
            </svg>
          )
        })()}

        {/* peștele care înoată (cu capul înainte); poziția o scrie rAF direct pe element */}
        {fish && !pull && (() => {
          const W = stageRef.current?.clientWidth ?? 680
          const solved = fish.state === 'hooked'
          const lb = buildLabel(fish.group.lesson, level, fish.word, solved)
          const fw = fishWidthFor(lb.len)
          return (
            <div
              ref={swimElRef}
              className={fish.state === 'miss' && level === 3 ? 'pf-robbed' : undefined}
              style={{
                position: 'absolute', left: 0, top: 0, willChange: 'transform',
                transform: level === 3
                  ? `translate3d(${(W / 2).toFixed(1)}px, ${fish.y.toFixed(1)}px, 0) translate(-50%,-50%)`
                  : swimTransform(fish, progressRef.current, W),
                zIndex: level === 3 && sharkSucking ? 5 : 2,
                opacity: level === 3 && fish.state === 'miss' ? 0 : 1,   // înghițit de rechin
                ['--suck-x' as string]: sharkSpec ? `${sharkSpec.bite + sharkSpec.mx}px` : '0px',
                ['--suck-y' as string]: sharkSpec ? `${sharkSpec.top + sharkSpec.my}px` : '0px',
                ['--suck-from-x' as string]: `${(W / 2).toFixed(1)}px`,
                ['--suck-from-y' as string]: `${fish.y.toFixed(1)}px`,
                animation: level === 3 && sharkSucking && fish.state === 'swimming'
                  ? `pf-suck ${SHARK_SUCK_MS}ms cubic-bezier(.5,0,.9,.6) forwards`
                  : fish.state === 'miss'
                  ? (level === 3 ? 'none' : `${(fish.dir ?? 1) === 1 ? 'pf-away' : 'pf-away-l'} 600ms ease-in forwards`)
                  : (level === 3 && fish.state === 'swimming' ? `pf-fish-enter ${FISH_ENTER_MS}ms ease-out` : undefined),
                ['--enter-x' as string]: `${-(W / 2 + fw)}px`,   // intră din stânga, dinspre marginea scenei
                ['--flip' as string]: fish.dir ?? 1,
              }}
            >
              <FishSvg
                body={level === 2 && !solved ? NEUTRAL : bodyColorFor(fish.group.lesson)}
                tricolor={!!bandsFor(fish.group.lesson.id) && !(level === 2 && !solved)}
                bands={bandsFor(fish.group.lesson.id) ?? undefined}
                label={lb.node} len={lb.len} width={fw} dir={fish.dir ?? 1}
              />
              {fish.group.kind === 'next' && <span style={{ position: 'absolute', top: -10, right: -4, fontSize: 13 }}>✨</span>}
            </div>
          )
        })()}
        {level === 3 && sharkSpec && ((sharkApproaching && fish?.state === 'swimming' && !pull) || sharkLeaving) && (
          <div
            key={sharkSpec.id}
            aria-hidden="true"
            className={`pf-shark-approach${sharkLeaving && !sharkExiting ? ' is-staying' : ''}${sharkExiting ? ' is-exiting' : ''}`}
            onAnimationEnd={() => { if (sharkExiting) resetShark() }}
            style={{
              top: sharkSpec.top,   // înălțime fixă: rămâne la nivelul peștelui și după ce acesta dispare
              ['--shark-start' as string]: `${sharkSpec.start}px`,
              ['--shark-bite' as string]: `${sharkSpec.bite}px`,
              ['--shark-end' as string]: `${sharkSpec.end}px`,
              ['--shark-dur' as string]: `${sharkSpec.dur}ms`,
            } as CSSProperties}
          >
            <span className="pf-shark-body"><SharkSwimmer width={sharkSpec.w} mode={(sharkExiting ? 'dash' : sharkLaugh ? 'pat' : sharkChomp ? 'chomp' : sharkOpen ? 'attack' : 'intro') as SharkMode} /></span>
            {sharkLaugh && !sharkExiting && <span className="pf-shark-laugh">Mua-ha-ha!</span>}
          </div>
        )}
        {/* peștele prins, atârnat de undiță / în zbor spre celulă (poziția o scrie rAF) */}
        {fish && pull && (() => {
          const lb = buildLabel(fish.group.lesson, level, fish.word, true)
          return (
            <div ref={pullFishRef} style={{ position: 'absolute', left: 0, top: 0, willChange: 'transform', zIndex: 4, transform: 'translate3d(-999px,-999px,0)', ['--flip' as string]: fish.dir ?? 1 }}>
              <div className={swallowed ? 'pf-gulp' : undefined}>
                <FishSvg
                  body={bodyColorFor(fish.group.lesson)}
                  tricolor={!!bandsFor(fish.group.lesson.id)}
                  bands={bandsFor(fish.group.lesson.id) ?? undefined}
                  label={lb.node} len={lb.len} width={fishWidthFor(lb.len)} wag={false} swallowed={swallowed} mouthOpen={!swallowed} dir={fish.dir ?? 1}
                />
              </div>
            </div>
          )
        })()}

        {/* pe pauză: buton alb cu chenar vișiniu închis și PLAY vișiniu, în centrul scenei */}
        {paused && !done && (
          <button
            type="button"
            className="pf-play-btn"
            aria-label="Continuă jocul"
            onClick={(e) => { e.stopPropagation(); togglePause() }}   // fără stopPropagation, tap-ul ar ajunge și la scenă și ar comuta de două ori
          >
            PLAY
          </button>
        )}

        {/* eșec: în locul butonului PLAY, 2 secunde, un oval alb mai mare cu chenar subțire în culoarea jocului; apoi nivelul reîncepe */}
        {done && !done.passed && (
          <div
            className="pf-tryagain"
            role="status"
            style={{ borderColor: lesson.color || '#6a0f2c', color: lesson.color || '#6a0f2c' }}
          >
            TRY AGAIN
          </div>
        )}

        {done?.passed && (
          <div style={overlayStyle}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              🎉 Reușit! — {Math.round(done.rate * 100)}%
            </div>
            <button onClick={start} style={pb}>Reia</button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: compact ? 10 : 14, marginTop: compact ? 8 : 16 }}>
        {visibleGroups.map(g => {
          const hinted = hintGroup?.lesson.id === g.lesson.id
          const sv = symbolView(g.lesson)   // butoanele: simbolul NOU (ƈ, đ…), nu cel vechi (s, t)
          const ringColor = bodyColorFor(g.lesson)
          const btnBg = bandsFor(g.lesson.id) ? bandsCssVertical(bandsFor(g.lesson.id)!) : ringColor   // chenarul butonului (benzi la tricolor)
          return (
            <button
              key={g.lesson.id}
              onClick={() => handlePress(g)}
              className={buzzId === g.lesson.id ? 'pf-wrong' : (hinted || (level === 3 && sharkApproaching && fish?.group.lesson.id === g.lesson.id)) ? 'pf-buzz' : undefined}
              style={{
                width: ansSize, height: ansSize, borderRadius: '50%', border: 'none', cursor: 'pointer', touchAction: 'manipulation', padding: 0,
                WebkitTapHighlightColor: 'transparent', userSelect: 'none', WebkitUserSelect: 'none',   // fără pătratul albăstrui la atingere / selecția simbolului
                background: btnBg,
                position: 'relative',
                ...({ '--pf-ring-bg': btnBg } as React.CSSProperties),
                boxShadow: hinted ? '0 0 0 5px rgba(0,0,0,.12)' : '0 1px 3px rgba(0,0,0,.15)',
                transition: 'box-shadow 200ms',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <span style={{ width: compact ? 63 : 57, height: compact ? 63 : 57, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: compact ? 28 : 24, fontWeight: 800, color: sv.color }}>
                <span style={sv.tricolor ? tricolorLetterStyle(6, sv.bands === TRICOLOR_BANDS ? 0.8 : 1, sv.bands) : sv.whiteOutlined ? WHITE_OUTLINED_TEXT_STYLE : undefined}>{ringify(sv.text)}</span>
              </span>
            </button>
          )
        })}
      </div>

      {!compact && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, fontSize: 13, color: '#555' }}>
          <span style={festiveScore} className={scoreFlash ? 'pf-score-flash' : undefined}>🎉 Scor: {score}</span>
        </div>
      )}

      <style>{`
        /* fără pătratul albăstrui de la atingere (evidențierea implicită a browserelor de telefon) pe nimic din joc:
           butoanele de răspuns, NEXT, scena (tap = pauză); nici selecția de text la apăsare lungă / dublu-tap */
        .pf-root, .pf-root * { -webkit-tap-highlight-color: transparent; }
        .pf-root { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
        .pf-root button { -webkit-appearance: none; appearance: none; }
        .pf-root button:focus:not(:focus-visible) { outline: none; }   /* fără inel de focus după click/atingere; rămâne la navigarea cu tastatura */
        .pf-root button::selection, .pf-root button *::selection { background: transparent; }
        @keyframes pf-play-pop { from { opacity: 0; transform: translate(-50%, -50%) scale(.85) } to { opacity: 1; transform: translate(-50%, -50%) scale(1) } }
        .pf-play-btn {
          position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 7;
          /* forma butonului START din coloanele /learn: pastilă (999px), chenar subțire, padding mai mare pe orizontală;
             proporțiile (chenar ≈ .12em, padding ≈ .5em × 1.3em) sunt ale lui START, scalate la o dimensiune de buton central */
          padding: 11px 31px; border-radius: 999px; cursor: pointer; touch-action: manipulation;
          background: #fff; color: #6a0f2c; border: 3px solid #6a0f2c;
          font: inherit; font-size: 22px; font-weight: 900; letter-spacing: 2px; line-height: 1;
          animation: pf-play-pop 160ms ease-out;
          -webkit-tap-highlight-color: transparent;
        }
        .pf-play-btn:hover { background: #fdf3f6; }
        .pf-play-btn:active { transform: translate(-50%, -50%) scale(.96); }
        .pf-play-btn:focus-visible { outline: 3px solid rgba(106,15,44,.35); outline-offset: 3px; }
        @media (prefers-reduced-motion: reduce) { .pf-play-btn { animation: none; } }
        .pf-tryagain {
          position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 7;
          /* mai mare decât PLAY: oval alb, chenar subțire, culoarea jocului */
          padding: 22px 64px; border-radius: 999px; background: #fff; border: 2px solid;
          font-size: 32px; font-weight: 900; letter-spacing: 3px; line-height: 1; white-space: nowrap;
          animation: pf-play-pop 160ms ease-out;
          pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) { .pf-tryagain { animation: none; } }
        @keyframes pf-buzz { 0%,100% { transform: translateX(0) scale(1) } 12% { transform: translateX(-5px) scale(1.12) } 25% { transform: translateX(5px) scale(1.12) } 37% { transform: translateX(-5px) scale(1.12) } 50% { transform: translateX(5px) scale(1.12) } 62% { transform: translateX(-3px) scale(1.06) } 75% { transform: translateX(3px) scale(1.06) } }
        .pf-buzz { animation: pf-buzz 450ms ease-in-out infinite; }
        @keyframes pf-wrong { 0%,100% { transform: translateX(0) } 15% { transform: translateX(-8px) rotate(-6deg) } 30% { transform: translateX(8px) rotate(6deg) } 45% { transform: translateX(-7px) rotate(-5deg) } 60% { transform: translateX(7px) rotate(5deg) } 80% { transform: translateX(-3px) } }
        .pf-wrong { animation: pf-wrong 420ms linear; }
        /* Cât vibrează (indiciu / răspuns greșit), butonul are în jur un cerc concentric, SUBȚIRE (2px), în culoarea chenarului lui
           (la butoanele tricolore: aceleași benzi). E un pseudo-element rotund cu mască, deci e rotund în orice browser. */
        /* spațiul dintre buton și cercul concentric (4px) e alb, nu gri/transparent */
        .pf-buzz, .pf-wrong { box-shadow: 0 0 0 4px #fff !important; }
        .pf-buzz::after, .pf-wrong::after {
          content: ''; position: absolute; inset: -6px; border-radius: 50%; pointer-events: none;
          background: var(--pf-ring-bg);
          -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px));
                  mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px));
        }
        /* Literele-țintă rămân subțiri și oscilează sus-jos; o oscilație completă durează 1,2 secunde. */
        @keyframes pf-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
        .eic-pulse { display: inline-block; transform-origin: center; font-weight: 300; animation: pf-float 1200ms ease-in-out 2; }   /* salt de 2 ori, apoi stă pe loc */
        @media (prefers-reduced-motion: reduce) { .eic-pulse { animation: none; } }
        @keyframes pf-tail { 0% { transform: rotate(0) } 50% { transform: rotate(14deg) } 100% { transform: rotate(0) } }
        .pf-tail { transform-origin: 80px 25px; animation: pf-tail 650ms ease-in-out infinite; }
        @keyframes pf-tail-once { 0% { transform: rotate(0) } 25% { transform: rotate(-16deg) } 60% { transform: rotate(14deg) } 100% { transform: rotate(0) } }
        .pf-tail-once { transform-origin: 80px 25px; animation: pf-tail-once 800ms ease-in-out 650ms 1 both; }
        @keyframes pf-wink { 0%, 100% { transform: scaleY(1) } 35%, 65% { transform: scaleY(.08) } }
        .pf-wink { transform-origin: 16px 21px; animation: pf-wink 700ms ease-in-out 300ms 1 both; }
        @media (prefers-reduced-motion: reduce) { .pf-tail-once, .pf-wink { animation: none } }
        @keyframes pf-away { 0% { opacity: 1; margin-left: 0 } 100% { opacity: 0; margin-left: 70px } }
        @keyframes pf-away-l { 0% { opacity: 1; margin-left: 0 } 100% { opacity: 0; margin-left: -70px } }
        @keyframes pf-eaten { 0% { opacity: 1; filter: blur(0); } 100% { opacity: 0; filter: blur(5px); } }
        @keyframes pf-shark-approach { from { transform: translateX(var(--shark-start)); } to { transform: translateX(var(--shark-bite)); } }
        @keyframes pf-shark-leave { from { transform: translateX(var(--shark-bite)); } to { transform: translateX(var(--shark-end)); } }
        .pf-shark-approach.is-staying { animation: none; transform: translateX(var(--shark-bite)); }
        .pf-shark-approach.is-exiting { animation: pf-shark-leave ${SHARK_EXIT_MS}ms ease-in forwards; }
        @keyframes pf-fish-enter { from { translate: var(--enter-x) 0; } to { translate: 0 0; } }
        .pf-shark-approach { position: absolute; left: 0; z-index: 4; line-height: 1; pointer-events: none; animation: pf-shark-approach var(--shark-dur, 6000ms) linear forwards; filter: drop-shadow(0 2px 2px rgba(0,0,0,.2)); }
        .pf-shark-body { display: inline-block; transform-origin: 60% 60%; }
        .pf-shark-laugh {
          position: absolute; left: 22px; bottom: 100%; margin-bottom: 2px; white-space: nowrap;
          font-size: 15px; font-weight: 800; font-style: italic; color: #b00020; line-height: 1;
          background: #fff; border: 2px solid #1a1006; border-radius: 12px; padding: 4px 9px;
          animation: pf-laugh-pop 250ms ease-out, pf-laugh-pulse 700ms ease-in-out 250ms infinite; filter: none;
        }
        @keyframes pf-gulp { 0% { transform: scale(1) } 35% { transform: scale(1.14, .9) } 100% { transform: scale(1) } }
        .pf-gulp { animation: pf-gulp 320ms ease-out; }
        .pf-fox-ha {
          position: absolute; left: 62%; bottom: 88%; white-space: nowrap; z-index: 3;
          font-size: 14px; font-weight: 800; font-style: italic; color: #b00020; line-height: 1;
          background: #fff; border: 2px solid #1a1006; border-radius: 12px; padding: 3px 8px;
          animation: pf-laugh-pop 250ms ease-out, pf-laugh-pulse 600ms ease-in-out 250ms infinite;
        }
        @media (prefers-reduced-motion: reduce) { .pf-gulp { animation: none } }
        @keyframes pf-laugh-pop { from { opacity: 0; transform: scale(.3); } to { opacity: 1; transform: scale(1); } }
        @keyframes pf-laugh-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.18); } }
        @keyframes pf-suck {
          from { transform: translate3d(var(--suck-from-x), var(--suck-from-y), 0) translate(-50%,-50%) rotate(0deg) scale(1); }
          to { transform: translate3d(var(--suck-x), var(--suck-y), 0) translate(-50%,-50%) rotate(-14deg) scale(.3); }
        }
        @keyframes pf-robbed-away { 0% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes pf-stolen { 0% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: translateX(-12px) scale(.15); } }
        .pf-robbed .eic-pulse { animation: pf-stolen 220ms ease-in forwards; }
        @keyframes pf-pop { 0% { transform: scale(.3); opacity: 0 } 70% { transform: scale(1.2); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
        @keyframes pf-tailpop { 0% { transform: translateY(14px); opacity: 0 } 60% { transform: translateY(-3px); opacity: 1 } 100% { transform: translateY(0); opacity: 1 } }
        .pf-tailpop { animation: pf-tailpop 400ms ease-out; }
        @keyframes pf-sway { 0%,100% { transform: rotate(-1.2deg) } 50% { transform: rotate(1.2deg) } }
        .pf-sway { animation: pf-sway 3.2s ease-in-out infinite; }
        @keyframes pf-ripple { 0% { transform: scale(.5); opacity: .9 } 100% { transform: scale(2); opacity: 0 } }
        .pf-ripple { transform-box: fill-box; transform-origin: center; animation: pf-ripple 2.2s ease-out infinite; }
        .pf-ripple2 { animation-delay: 1.1s; }
        @keyframes pf-rod-rest { 0%,100% { transform: rotate(0deg) } 34% { transform: rotate(-1.25deg) } 68% { transform: rotate(.55deg) } }
        .pf-rod-rest { animation: pf-rod-rest 5.4s ease-in-out infinite; }
        @keyframes pf-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(3px) } }
        .pf-float { animation: pf-bob 1.6s ease-in-out infinite; }
        @keyframes pf-score-flash { 0% { transform: scale(1) } 40% { transform: scale(1.35) rotate(-2deg) } 100% { transform: scale(1) } }
        .pf-score-flash { animation: pf-score-flash 400ms ease-out; display: inline-block; }
        @keyframes pf-bubble { 0% { transform: translateY(0) scale(.6); opacity: 0 } 15% { opacity: .8 } 100% { transform: translateY(-150px) scale(1); opacity: 0 } }
        .pf-bubbles { position: absolute; left: 0; right: 0; bottom: 0; height: ${stageH - SKY_H}px; pointer-events: none; }
        .pf-bubbles span { position: absolute; bottom: ${SAND_H}px; width: 5px; height: 5px; border-radius: 50%; background: rgba(255,255,255,.7); animation: pf-bubble 3.6s linear infinite, pf-wob 1.7s ease-in-out infinite alternate; }
        .pf-bubbles span:nth-child(1) { left: 22%; animation-delay: 0s; }
        .pf-bubbles span:nth-child(2) { left: 52%; width: 4px; height: 4px; animation-delay: 1.2s; }
        .pf-bubbles span:nth-child(3) { left: 82%; width: 6px; height: 6px; animation-delay: 2.3s; }
        .pf-bubbles span:nth-child(4) { left: 38%; width: 3px; height: 3px; animation-duration: 4.6s, 1.4s; animation-delay: 0.7s; }
        .pf-bubbles span:nth-child(5) { left: 65%; width: 5px; height: 5px; animation-duration: 3.1s, 2s; animation-delay: 1.9s; }
        .pf-bubbles span:nth-child(6) { left: 10%; width: 4px; height: 4px; animation-duration: 4.2s, 1.6s; animation-delay: 3s; }
        .pf-bubbles span:nth-child(7) { left: 92%; width: 3px; height: 3px; animation-duration: 5s, 1.5s; animation-delay: 2.6s; }
        @keyframes pf-wob { 0% { translate: -4px 0 } 100% { translate: 5px 0 } }
        @keyframes pf-mote { 0% { transform: translate(0,0); opacity: .15 } 50% { opacity: .65 } 100% { transform: translate(26px,-14px); opacity: .15 } }
        .pf-motes { position: absolute; left: 0; right: 0; pointer-events: none; }
        .pf-motes span { position: absolute; border-radius: 50%; background: rgba(255,255,255,.9); animation: pf-mote 9s ease-in-out infinite alternate; }
        @keyframes pf-caustic { 0% { background-position: 0 0, 45px 20px } 100% { background-position: 90px 0, -45px 20px } }
        .pf-caustic { position: absolute; left: 0; right: 0; height: 70px; pointer-events: none; animation: pf-caustic 12s linear infinite;
          background-image: radial-gradient(ellipse 26px 7px at 30px 14px, rgba(255,255,255,.55), transparent 70%), radial-gradient(ellipse 20px 6px at 20px 22px, rgba(255,255,255,.4), transparent 70%);
          background-size: 90px 40px, 90px 40px;
          -webkit-mask-image: linear-gradient(transparent, #000 90%); mask-image: linear-gradient(transparent, #000 90%); }
        @keyframes pf-rays-drift { 0% { transform: translateX(-3%) } 100% { transform: translateX(3%) } }
        .pf-rays { position: absolute; left: -20%; width: 140%; pointer-events: none; animation: pf-rays-drift 9s ease-in-out infinite alternate;
          background: repeating-linear-gradient(105deg, transparent 0 70px, rgba(255,255,255,.22) 70px 100px, transparent 100px 190px);
          -webkit-mask-image: linear-gradient(#000, transparent 85%); mask-image: linear-gradient(#000, transparent 85%); }
        @keyframes pf-weed { 0%,100% { transform: rotate(-5deg) } 50% { transform: rotate(5deg) } }
        .pf-weed { position: absolute; pointer-events: none; transform-origin: 50% 100%; animation: pf-weed 3.4s ease-in-out infinite; }
        @keyframes pf-dock { 0%,100% { transform: rotate(-0.35deg) } 38% { transform: rotate(0.7deg) translateY(-1px) } 68% { transform: rotate(-0.15deg) translateY(0.4px) } }
        .pf-fox { transform-origin: 40% 100%; animation: pf-dock 6.4s ease-in-out infinite; }
        @keyframes pf-sign-sway { 0%,100% { transform: rotate(-1.4deg) } 50% { transform: rotate(1.4deg) } }
        .pf-sign { transform-origin: 50% 0; animation: pf-sign-sway 5.6s ease-in-out infinite; cursor: pointer; -webkit-tap-highlight-color: transparent; }
        .pf-sign:hover:not(:disabled) { animation-duration: 1.8s; filter: brightness(1.08); }
        .pf-sign:active:not(:disabled) { animation: none; transform: scale(.96); }
        .pf-sign:focus-visible { outline: 2px solid #4472C4; outline-offset: 3px; border-radius: 6px; }
        .pf-sign:disabled { animation: none; cursor: not-allowed; filter: grayscale(.75) opacity(.55); }
        @media (prefers-reduced-motion: reduce) { .pf-sign { animation: none; } }
        @media (prefers-reduced-motion: reduce) { .pf-rays, .pf-weed, .pf-motes span, .pf-caustic, .pf-fox, .pf-rod-rest { animation: none } }
      `}</style>
    </div>
    </div>
  )
}


const pillBtn: React.CSSProperties = {
  border: '1px solid #e8e6e1', background: '#f8f7f4', borderRadius: 999,
  padding: '6px 14px', fontSize: 12.5, cursor: 'pointer',
}
const overlayStyle: React.CSSProperties = {
  position: 'absolute', inset: 0, zIndex: 6, background: 'rgba(255,255,255,.93)',
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
}
const festiveScore: React.CSSProperties = {
  fontFamily: '"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive, sans-serif',
  fontWeight: 800, fontSize: 20, letterSpacing: 0.3,
  background: 'linear-gradient(90deg, #ff8a3d, #ffb703, #ff8a3d)',
  WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
}
