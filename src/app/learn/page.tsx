'use client'

import { speakWord, warmUpVoices } from '@/lib/speak'
import { playStarChime, playLevelFanfare } from '@/lib/sound'
import { LEVELS as ALL_LEVELS, STORAGE_KEY, LAYOUT_VERSION, parseSavedProgress, REPS_PER_LESSON, type SavedProgress, type Level, type Lesson, type LessonWord, type Accent } from '@/lib/levels'
import { Cup, Confetti } from '@/components/game/Cup'
import { Mascot } from '@/components/game/Mascot'
import MascotReward, { useMascotReward } from '@/components/game/MascotReward'
import { type FoxTip, type FoxMood } from '@/components/game/FoxHelper'
import { FoxTips } from '@/components/game/FoxTips'
import { Fragment, useState, useCallback, useEffect, useRef, useMemo, type CSSProperties, type TouchEvent as ReactTouchEvent, type MouseEvent as ReactMouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ringify } from '@/components/SymbolText'
import { HelpSign } from '@/components/game/HelpSign'
import { tricolorLetterStyle, bandsFor, underlineColorFor, bandsCssHorizontal } from '@/lib/tricolorStyle'
import WordRenderer from '@/components/WordRenderer'
import { OnboardingSoundIntro } from '@/components/game/OnboardingSoundIntro'
import { MascotIntro } from '@/components/game/MascotIntro'
import { StyledWaWord, WA_STYLED_WORDS, countSyllables } from '@/components/game/StyledWaWord'
import { FoxReel, FACE_IDLE_REEL, FACE_SPEAK_REEL } from '@/components/game/useFrameCycle'
import { StarIcon } from '@/components/game/StarIcon'
import { symbolView, oldNewText, WHITE_OUTLINED_TEXT_STYLE, CONSONANT_IDS, CONSONANT_BLACK } from '@/lib/symbolDisplay'
import type { RenderNode } from '@/lib/renderNode'
import { BuleleVulpiiOverlay, type BuleleVulpiiOverlayConfig } from '@/components/game/BuleleVulpiiOverlay'

/** Triunghi ▶ desenat (SVG), nu caracter: pe iPhone caracterul ▶ ajunge emoji într-un pătrat. Ia culoarea textului. */
function PlayTri() {
  return (
    <svg viewBox="0 0 10 12" width="0.8em" height="0.95em" fill="currentColor" aria-hidden="true" focusable="false"
      style={{ display: 'inline-block', verticalAlign: '-0.1em' }}>
      <path d="M0 0 L10 6 L0 12 Z" />
    </svg>
  )
}


const POP_DURATION_MS = 5000    // how long the per-column cup→star pop animation plays
const LEVEL_POP_MS = 1800       // how long the big level-cup celebration plays
const REVEAL_MS = 900           // how long a freshly-unlocked column's reveal-in animation plays
const AUTO_DELAY_MS = 1650      // default gap between words — user-adjustable via the speed slider
const AUTO_DELAY_KEY = 'eic-auto-delay-ms'
const SOUND_INTRO_SEEN_KEY = 'eic-sound-intro-seen'
const BEGINNER_NOTE_SEEN_KEY = 'eic-beginner-note-seen'
const REVIEW_THRESHOLD = 3      // clicking one word this many times sends it to "Cuvinte de exersat"
const LETTER_FOX_PROMPT = "Repeat after me!"   // mesajul vulpii la click pe litera din capul coloanei

// Alege accentul efectiv al unui cuvânt: override-ul cuvântului > accentul
// coloanei > 'en-US' implicit.
const resolveAccent = (w: { accent?: Accent }, l: { accent?: Accent }): Accent =>
  w.accent ?? l.accent ?? 'en-US'

// ── Pagina /learn arată doar WORDS_PER_COLUMN cuvinte per coloană (primele 4
//   din levels.ts), cu o excepție: prima coloană (/a/) are setul ei propriu.
//   Filtrul e LOCAL paginii — levels.ts (partajat cu landing, jocuri, debug)
//   rămâne neatins. `LEVELS` de mai jos umbrește deliberat importul, ca tot
//   restul fișierului să lucreze automat cu lista scurtă.
//   bug/son: accent en-GB explicit, ca la coloana STRUT (dicționarul US le
//   transcrie cu schwa → ar ieși negre, nu verzi). ──
const WORDS_PER_COLUMN = 4
const COLUMN_WORD_OVERRIDES: Record<string, LessonWord[]> = {
  a: [
    { text: 'farm', mark: 'a' },
    { text: 'hard', mark: 'a' },
    { text: 'bug',  mark: 'u', accent: 'en-GB' },
    { text: 'son',  mark: 'o', accent: 'en-GB' },
  ],
  // /o/ (roz): not prima, four (ou roz), salt (a roz, l gri), hawk (aw roz)
  // not: accent britanic (/ɒ/ — în americană „not" are /ɑ/, nu /ɒ/)
  o: [
    { text: 'not', mark: 'o', accent: 'en-GB' },
    { text: 'four', mark: 'ou' },
    { text: 'salt', mark: 'a' },
    { text: 'hawk', mark: 'aw' },
  ],
  // u: moon, blue, fruit, soup
  u: [
    { text: 'moon',  mark: 'oo' },
    { text: 'blue',  mark: 'ue' },
    { text: 'fruit', mark: 'ui' },
    { text: 'soup',  mark: 'ou' },
  ],
  // ỷu: cute, music, new (în loc de use), beauty (în loc de computer).
  // new: en-GB explicit — în US „new” e /nu/ (fără yod), n-ar mai aparține coloanei /ỷu/.
  ju: [
    { text: 'cute',   mark: 'u' },
    { text: 'music',  mark: 'u' },
    { text: 'new',    mark: 'ew', accent: 'en-GB' },
    { text: 'beauty', mark: 'eau' },
  ],
  // aỷ: „my” pe primul loc
  ai: [
    { text: 'my',    mark: 'y' },
    { text: 'night', mark: 'i' },
    { text: 'time',  mark: 'i' },
    { text: 'like',  mark: 'i' },
  ],
  // aw: „flower” în loc de „now”
  au: [
    { text: 'loud',   mark: 'ou' },
    { text: 'cow',    mark: 'ow' },
    { text: 'house',  mark: 'ou' },
    { text: 'flower', mark: 'ow' },
  ],
  // ə+ (l̩/m̩): „uncle” cu accent en-GB, ca „u” să fie /ʌ/ (US îl transcrie cu schwa → ar ieși negru)
  'syllabic-lm': [
    { text: 'little', mark: 'le' },
    { text: 'table',  mark: 'le' },
    { text: 'apple',  mark: 'le' },
    { text: 'uncle',  mark: 'le', accent: 'en-GB' },
  ],
  // wa: once (exemplul de bază) + one, someone, croissant — stilul fiecărei litere e în WA_STYLED_WORDS
  wa: [
    { text: 'once',      mark: 'o' },
    { text: 'one',       mark: 'o' },
    { text: 'someone',   mark: 'o' },
    { text: 'croissant', mark: 'oi' },
  ],
}

// Poziția medalionului vulpii din coloana activă, în coordonate viewport — de aici decolează vulpea
// când se deschide jocul (vezi FoxFlight). `undefined` dacă medalionul nu e pe ecran: jocul se deschide direct.
function foxOrigin() {
  if (typeof document === 'undefined') return undefined
  const el = document.querySelector('.aik-corner-head') as HTMLElement | null
  if (!el) return undefined
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : undefined
}
// Coloanele de consoane sunt NEGRE (culoare + etichetă), nu violet/portocaliu/etc. Local paginii — levels.ts neatins.
// Lecția terminată se strânge și zboară vizual în butonul ei din linia de simboluri de sus
// (clonă a coloanelor, animată peste pagină; pagina reală trece imediat la lecția următoare).
function flyGridToBar(group: number) {
  if (typeof document === 'undefined') return
  const grid = document.querySelector('.lesson-grid') as HTMLElement | null
  const btn = document.querySelector(`[data-symbol-group="${group}"]`) as HTMLElement | null
  if (!grid || !btn) return
  const a = grid.getBoundingClientRect()
  const b = btn.getBoundingClientRect()
  if (!a.width || !b.width) return
  const wrap = document.createElement('div')
  wrap.className = 'lesson-layout lesson-fly'
  wrap.setAttribute('aria-hidden', 'true')
  Object.assign(wrap.style, {
    position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`,
    margin: '0', padding: '0', zIndex: '9999', pointerEvents: 'none', transformOrigin: '0 0',
    transition: 'transform 750ms cubic-bezier(.55,0,.25,1), opacity 750ms ease-in',
  })
  wrap.appendChild(grid.cloneNode(true))
  document.body.appendChild(wrap)
  requestAnimationFrame(() => requestAnimationFrame(() => {
    wrap.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`
    wrap.style.opacity = '0.2'
  }))
  window.setTimeout(() => {
    wrap.remove()
    btn.classList.add('is-landed')
    window.setTimeout(() => btn.classList.remove('is-landed'), 600)
  }, 780)
}

const LEVELS: Level[] = ALL_LEVELS.map(lvl => ({
  ...lvl,
  lessons: lvl.lessons.map(l => ({
    ...l,
    ...(CONSONANT_IDS.has(l.id) ? { color: CONSONANT_BLACK, tabLabel: l.id === 'syllabic-lm' ? l.tabLabel : 'Negru' } : {}),
    words: (COLUMN_WORD_OVERRIDES[l.id] ?? l.words).slice(0, WORDS_PER_COLUMN),
  })),
}))

// ── Repetări automate: la deschiderea unei coloane, ascultarea pornește
//   singură și se repetă de REPS_PER_LESSON ori (câte o stea per repetare). ──
// ── Migrare: progresul salvat e pe INDICI (nivel, coloană); mutarea coloanelor schwa, ỷ și w după u e tratată
//   în `parseSavedProgress` (lib/levels.ts). Aici doar aducem orice rând la forma curentă din LEVELS
//   (completare/tăiere), ca un `colUnlocked[nivel][coloană]` lipsă să nu strice pagina. ──
function fitToLevels<T>(rows: T[][] | undefined, fill: (levelIdx: number, colIdx: number) => T): T[][] {
  return ALL_LEVELS.map((lvl, li) => lvl.lessons.map((_, ci) => rows?.[li]?.[ci] ?? fill(li, ci)))
}

const REP_START_DELAY_MS = 900    // pauza dintre deschiderea coloanei și prima repetare
const REPLAY_GAP_MS = 1200        // pauza dintre repetările din RE-PLAY (fără animația stelei)
const REP_GAP_MS = 3000           // pauza dintre repetări (lasă loc animației stelei/vulpii, ~2850ms)
const LETTER_PULSE_GAP_MS = 1100  // pauza dintre cele 3 zvâcniri ale literei la deschiderea coloanei
const LETTER_PULSE_AFTER_MS = 7500 // așteptare după ritualul ×3 înainte de auto-repetarea cuvintelor

// Toate cuvintele din toate lecțiile, o singură dată — sursă pentru fetch-ul
// batch către /api/words la montare, care înlocuiește MarkedWord (colora
// manual doar substring-ul `mark`, cu o culoare hardcodată din CSS) cu
// WordRenderer (motorul real): fiecare literă din fiecare cuvânt își ia
// culoarea ei reală din pipeline, nu doar grupul-țintă.
const ALL_LESSON_WORDS: string[] = Array.from(new Set(
  LEVELS.flatMap(lvl => lvl.lessons.flatMap(l => l.words.map(w => w.text.toLowerCase())))
))

// ── Bulele Vulpii — toate coloanele din tot parcursul, într-o singură listă
//   plată, în ordinea în care se deblochează (nivel după nivel). Servește
//   DOAR la ales distractorii ("sunete anterioare") și sunetul următor
//   pentru mini-jocul de baloane de după fiecare coloană — nu schimbă
//   nimic din LEVELS/colUnlocked. ──
const FLAT_LESSONS: Lesson[] = LEVELS.flatMap(lvl => lvl.lessons)
function flatIndexOf(levelIdx: number, columnIdx: number): number {
  let idx = 0
  for (let i = 0; i < levelIdx; i++) idx += LEVELS[i].lessons.length
  return idx + columnIdx
}

// ── Inventar plat al tuturor simbolurilor (lecțiilor) cu poziția lor în
//   LEVELS — folosit exclusiv de bara permanentă de selectare a simbolurilor.
//   Ordinea = ordinea de deblocare; gruparea vizuală „câte patru” se face
//   în UI (gap la fiecare 4 indici). Nu modifică inventarul și nu inventează
//   simboluri. ──
const ALL_SYMBOLS: { lesson: Lesson; levelIdx: number; colIdx: number }[] =
  LEVELS.flatMap((lvl, levelIdx) =>
    lvl.lessons.map((lesson, colIdx) => ({ lesson, levelIdx, colIdx }))
  )

// Accentul de COLORARE per cuvânt (nu doar audio) — până acum `resolveAccent`
// alimenta doar redarea vocală (speak.ts); fără el trecut și la /api/words,
// motorul alegea mereu implicit varianta US pentru colorare (regulă corectă
// și intenționată pentru rhotic — vezi db.ts selectBest — dar greșită pentru
// cazuri ca STRUT, unde US-ul acestui dicționar transcrie /ʌ/ ca schwa,
// nefiind deloc despre rhotic). Construit o singură dată, la nivel de modul,
// din aceeași sursă de adevăr (`resolveAccent`) ca audio-ul, ca cele două să
// nu mai poată diverge.
const ALL_LESSON_WORD_ACCENTS: Record<string, 'uk' | 'us'> = Object.fromEntries(
  LEVELS.flatMap(lvl => lvl.lessons.flatMap(l => l.words.map(w =>
    [w.text.toLowerCase(), resolveAccent(w, l) === 'en-GB' ? 'uk' : 'us'] as const
  )))
)
// Numărul global al fiecărei lecții (1, 2, 3... peste toate nivelurile, nu
// doar 1-4 repetat per nivel) — id-ul coloanei -> poziția ei în ordinea
// completă din LEVELS. Calculat o singură dată, la nivel de modul.
const GLOBAL_LESSON_NUMBER: Record<string, number> = Object.fromEntries(
  LEVELS.flatMap(lvl => lvl.lessons.map(l => l.id)).map((id, i) => [id, i + 1])
)

// /ɔɪ/ off-glide diacritic (Vulpea șireată legend: "boỷ=ỉ") — the print
// reference marks the SECOND letter of the "oy"/"oi" spelling with a
// diacritic instead of a plain letter: 'y' → 'ỷ' ("boy" → "boỷ"), 'i' → 'ỉ'
// ("point"/"coin" → "poỉnt"/"coỉn"). Scoped to lesson id 'y' (coloana ỷ) only — this is
// the one column the reference book shows this for; other diphthong columns
// (ai/au/ei/ju) aren't confirmed against the book yet, so left untouched.
// Per Dorel's request, the diacritic letter is ALSO its own colour — red
// #CC0000 (the ỷ glide), distinct from the 'o' of "oy"/"oi", which stays pink
// #FF70B8 in the engine-rendered words (the normal case, confirmed design);
// in this fallback renderer the rest of the mark follows var(--lesson-color).
// Matches engine/display.ts's OFFGLIDE_COLOR.
const OFFGLIDE_DIACRITIC: Record<string, string> = { y: 'ỷ', Y: 'Ỷ', i: 'ỉ', I: 'Ỉ' }
const OFFGLIDE_COLOR = '#CC0000'

// Randează un cuvânt colorând + subliniind DOAR grupul-țintă (mark). w și y
// au statut de vocală (ca a/e/i/o/u) — deci literele colorate ȘI subliniate
// din interiorul mark-ului sunt vocale+w+y; consoanele adevărate rămân
// negre/gri, niciodată colorate. La cuvinte monosilabice sublinierea
// dispare complet, culoarea rămâne.
function MarkedWord({ text, mark, lessonId, isLocked, isPlaying }: { text: string; mark: string; lessonId?: string; isLocked?: boolean; isPlaying?: boolean }) {
  const idx = text.toLowerCase().indexOf(mark.toLowerCase())
  const isMonosyllabic = countSyllables(text) === 1

  if (idx === -1) return <>{text}</>

  const markEnd  = idx + mark.length
  const before   = text.slice(0, idx)
  const markText = text.slice(idx, markEnd)
  const after    = text.slice(markEnd)
  const isVowelLike = (ch: string) => /[aeiouwy]/i.test(ch) // vocale + w + y — colorare ȘI underline

  // Doar coloana 'y' = ỷ (/ɔɪ/): ultima literă a mark-ului ('y' sau 'i') se
  // afișează cu diacritic ȘI cu propria culoare roșie, restul mark-ului
  // (ex. 'o') rămâne roz (#FF70B8) în cuvintele randate de motor; aici, în
  // fallback, urmează culoarea coloanei (var(--lesson-color)).
  const diacriticIdx = lessonId === 'y' && markText.length > 0
    ? markText.length - 1
    : -1

  // Coloana 'ou' (/əʊ/): engine/display.ts randează acest sunet mereu cu
  // tricolorul românesc (albastru/galben/roșu, gradient vertical pe
  // fereastra de cerneală a fontului), niciodată galben plat — vezi
  // TRICOLOR_GRADIENT_SOUNDS din display.ts și lib/tricolorStyle.ts.
  // Fiecare literă a mark-ului își ia propriul ciclu tricolor complet
  // (verificat pe "Vulpea șireată" — "oa"/"ow" nu întind un singur
  // gradient pe ambele litere). Coloanele blocate rămân pe stilul vechi
  // (culoare plată, estompată de CSS) ca să nu se "trădeze" prin gradient.
  const triBands = bandsFor(lessonId ?? '')   // 'ou' → tricolor românesc; 'wa' → negru–galben–negru
  const isTricolorLesson = !!triBands && !isLocked
  // În „mercy”, litera e are un underscore negru, separat de marcajul c → /s/.
  const underlineMercyE = text.toLowerCase() === 'mercy' && mark.toLowerCase() === 'c'

  return (
    <>
      {underlineMercyE
        ? [...before].map((ch, i) => (
            <span
              key={i}
              style={i === 1 ? {
                textDecoration: 'underline',
                textDecorationColor: '#000',
                textUnderlineOffset: '4.7px',
                textDecorationThickness: '2px',
              } : undefined}
            >
              {ch}
            </span>
          ))
        : before}
      {[...markText].map((ch, i) => {
        const vowelLike = isVowelLike(ch)

        if (isTricolorLesson && vowelLike) {
          const underline = !isMonosyllabic
          return (
            <span
              key={i}
              style={{
                ...tricolorLetterStyle(2, 0.9, triBands ?? undefined, 3.33, 0.9),
                // `currentColor` (used by .lesson-word.is-playing's glow
                // rule) is 'transparent' here since the gradient fill sets
                // color:transparent — so the playing-glow needs its own
                // explicit white drop-shadow instead of relying on the
                // shared CSS class.
                ...(isPlaying ? { filter: 'drop-shadow(0 0 3px #fff) drop-shadow(0 0 8px #FCD116)' } : {}),
                ...(underline
                  ? {
                      textDecoration: 'underline',
                      textDecorationColor: underlineColorFor(triBands!),
                      textUnderlineOffset: '4.7px',
                      textDecorationThickness: '2px',
                    }
                  : {}),
              }}
            >
              {ch}
            </span>
          )
        }

        const classes = [
          vowelLike ? 'lesson-word-mark' : '',
          vowelLike && !isMonosyllabic ? 'lesson-word-mark-underline' : '',
        ].filter(Boolean).join(' ')
        const isDiacritic = i === diacriticIdx
        const display = lessonId === 'zh' && ch.toLowerCase() === 's' ? 'š' : lessonId === 'w' && ch.toLowerCase() === 'u' ? 'ű' : (isDiacritic ? (OFFGLIDE_DIACRITIC[ch] ?? ch) : ch)
        const style = isDiacritic ? { color: OFFGLIDE_COLOR } : undefined
        return <span key={i} className={classes || undefined} style={style}>{display}</span>
      })}
      {after}
    </>
  )
}

/* Același stil de simbol în bara permanentă și în antetul coloanei.
   Păstrează excepțiile vizuale (tricolor, diacritică roșie, alb conturat)
   într-un singur loc, ca cele două reprezentări să nu divergă. */
// Simbolul din CAPUL coloanei poate fi altul decât simbolul lecției: la coloana „đ" (-ed → /t/) capul
// arată „t". La activare (ritual / click) apare în dreapta un tabel mic cu variantele grafice
// care corespund sunetului (ex. sh → ŝ, t̂, ŝŝ, ĉ). Capul coloanei + butoane = simbol de BAZĂ
// (sh, z, gz…); variantele doar în acest tabel la activare.
const HEAD_SYMBOL_ALIAS: Record<string, { show: string; eq: string }> = {
  // (zh nu mai are alias: simbolul principal e š, vezi symbolDisplay.ts)
}
const HEAD_EQ_VISIBLE_MS = 2800

// Caseta „= …” de lângă simbolul din cap, la activare — la TOATE consoanele și la schwa cu plus (ə+), (simbolul de bază = simbolul coloanei: ƈ, đ).
// Aceeași casetă ca la sh (alb, chenar rotunjit): SUS, diacriticul într-un pătrățel (ca variantele lui gz),
// DEDESUBT literele/variantele echivalente care îl poartă. Cap + butoane = simbol de BAZĂ (sh, z, gz…); diacriticele apar doar aici.
// Diacriticele vin din spec (EiC-tehnic-spec.md, Tabel 1 — „Grafem EiC (cu diacritic)"), nu din memorie:
//   semn combinabil → arătăm SEMNUL în pătrățel (ˆ ˘ ¨ ˙ ˇ ˚); semn care face corp comun cu litera (cârlig, bară) → litera (ƈ, ɦ, đ).
//   dia  = ce stă în pătrățel      vars = literele cu diacritic (sau scrierile) de dedesubt
interface HeadEqBox { dia: string[]; vars: string[]; squareVars?: boolean }
const DIA_MARKS = new Set(['ˆ', '˘', '¨', '˙', 'ˇ', '˚'])   // semnele combinabile (stau sus în „em box”, se centrează vizual cu .dia-mark)
const HEAD_EQ_BOX: Record<string, HeadEqBox> = {
  // Fără glifă și fără pătrățel de diacritic în casetă (eliminate la cerere): rămâne doar „=” și variantele echivalente.
  sh:            { dia: [], vars: ['ŝ', 't̂', 'ŝŝ', 'ĉ'] },        // s→ŝ, t→t̂, c→ĉ, ss→ŝŝ
  dj:            { dia: [], vars: ['j', 'ğğ', 'dğ'] },            // simbolul ğ = j; gg→ğğ, dg→dğ
  ch:            { dia: [], vars: ['c̈', 'ẗ'] },                   // c→c̈, t→ẗ
  'dot-z':       { dia: [], vars: ['z', 'ẋ'] },                   // simbolul ṡ = z, iar x→ẋ
  'ring-gz':     { dia: [], vars: ['gz'] },                       // simbolul x̊ (x→/gz/: exam) = gz
  'tilde-v':     { dia: [], vars: ['v'] },                        // simbolul ᵮ (f→/v/: of) = litera v
  w:             { dia: [], vars: ['w'] },                        // simbolul ű (u→/w/: queen, quick) = litera w
  zh:            { dia: [], vars: ['zh', 'ǧ'] },                  // simbolul š = zh; g→ǧ
  y:             { dia: [], vars: ['ỉ'] },                        // ỷ = ỉ: oɪ — y→ỷ (boy, toy), i→ỉ (coin, point)
  'syllabic-lm': { dia: [], vars: ['l', 'm'] },                   // ə+ : doar literele
  'c-hook':      { dia: [], vars: ['s'] },                         // simbolul ƈ (c→/s/: cent) = s
  'd-hat':       { dia: [], vars: ['t'] },                         // simbolul đ (-ed→/t/: helped) = t
  'gh-ph-f':     { dia: [], vars: ['gh', 'ph'] },                 // /f/: f, ff, ph, gh
}
// Schwa cu r (id „schwa”, ə) nu are casetă: capul arată deja ə. O consoană nouă, fără intrare în tabel, primește simbolul cărții (lesson.letter).
function headEqBox(l: Lesson): HeadEqBox | null {
  if (HEAD_EQ_BOX[l.id]) return HEAD_EQ_BOX[l.id]
  if (l.id === 'th' || l.id === 'dh') return null   // simbolul de bază e deja tɦ / dh: caseta „=” ar repeta același lucru
  if (CONSONANT_IDS.has(l.id) && l.id !== 'schwa' && l.letter !== symbolView(l).text) return { dia: [], vars: [l.letter] }
  return null
}

// Telefon: caseta de variante se deschide în dreapta simbolului; la coloanele din dreapta ar ieși din ecran,
// deci o mutăm în STÂNGA simbolului (atributul data-flip, citit de globals.css). Se măsoară înainte de pictare.
function flipVariantsIfOffscreen(el: HTMLElement | null) {
  if (!el || typeof window === 'undefined') return
  el.removeAttribute('data-flip')
  if (!window.matchMedia('(max-width: 720px)').matches) return
  const vw = document.documentElement.clientWidth
  if (el.getBoundingClientRect().right > vw - 4) el.setAttribute('data-flip', '1')
}

function lessonSymbolTextStyle(lesson: Lesson, unlocked: boolean): CSSProperties | undefined {
  if (!unlocked) return undefined
  const sv = symbolView(lesson)
  const tri = bandsFor(lesson.id)
  if (tri) return tricolorLetterStyle(8, 0.63, tri, 1.17, 0.9)
  if (sv.whiteOutlined) return WHITE_OUTLINED_TEXT_STYLE
  if (lesson.id === 'y') return { color: OFFGLIDE_COLOR }
  return { color: sv.color }
}

export default function LearnPage() {
  const router = useRouter()
  const [levelIndex, setLevelIndex]         = useState(0)
  // Bara este împărțită în grupuri fixe de câte patru simboluri.
  // Selectarea unui grup nou activează prima lui coloană deblocată (mare, sus; celelalte mici dedesubt).
  const [selectedSymbolGroup, setSelectedSymbolGroup] = useState(0)
  // Bara de simboluri e o bandă derulabilă liber (deget / mouse / rotiță); ref-ul e folosit
  // doar ca să aducem grupul selectat la mijloc când se schimbă.
  const symbolBarRef = useRef<HTMLDivElement>(null)
  const symbolBarFirstRef = useRef(true)
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const [unlockedLevels, setUnlockedLevels] = useState<boolean[]>(() => LEVELS.map((_, i) => i === 0))
  // Dimensionat dinamic din level.lessons.length — NU mai presupune 4
  // lecții/nivel (era hardcodat, bug găsit la Nivelul 5, care are 1 singură
  // coloană: cu [i===0,false,false,false] hardcodat, coloana 0 a oricărui
  // nivel cu alt număr de lecții decât 4 fie nu se deschidea, fie array-ul
  // avea sloturi fantomă în plus).
  const [colUnlocked, setColUnlocked]       = useState<boolean[][]>(() => LEVELS.map((lvl, i) => lvl.lessons.map((_, ci) => i === 0 && ci === 0)))
  const [starsEarned, setStarsEarned]       = useState<number[][]>(() => LEVELS.map(lvl => lvl.lessons.map(() => 0)))
  const [active, setActive]                 = useState(0)

  // ── OnboardingSoundIntro — micro-demo animat, o singură dată per lecție
  //   ("prima dată când elevul deschide o categorie nouă de sunet"). Set de
  //   id-uri de lecție deja văzute, persistat separat de progres — ca elevul
  //   să nu re-vadă demo-ul la fiecare vizită, doar prima dată per sunet.
  const [seenIntros, setSeenIntros] = useState<Set<string>>(() => new Set())
  const [introHydrated, setIntroHydrated] = useState(false)
  const [introLesson, setIntroLesson] = useState<Lesson | null>(null)
  // Cuvântul demo din cardul „Un sunet nou": coloana /a/ folosește „bug" (doar „u" colorat),
  // celelalte coloane primul cuvânt. Doar literele din `mark` se colorează.
  const introExample: LessonWord | null = introLesson
    ? (introLesson.id === 'a' ? introLesson.words.find(w => w.text === 'bug') : undefined) ?? introLesson.words[0]
    : null
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SOUND_INTRO_SEEN_KEY)
      if (raw) setSeenIntros(new Set(JSON.parse(raw)))
    } catch { /* ignore */ }
    setIntroHydrated(true)
  }, [])

  // ── Nota "beginner" (th=t, dh=d) — un mesaj de la vulpe, o singură dată
  //   per lecție care are `beginnerNote`, NU o transformare de randare/audio
  //   (analogia din carte e cu sunete ROMÂNEȘTI, nu o schimbare a
  //   cuvântului englezesc). Tracking separat de seenIntros — sunt lucruri
  //   conceptual diferite (demo animat vs. sfat text).
  const [seenBeginnerNotes, setSeenBeginnerNotes] = useState<Set<string>>(() => new Set())
  const [beginnerNoteHydrated, setBeginnerNoteHydrated] = useState(false)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BEGINNER_NOTE_SEEN_KEY)
      if (raw) setSeenBeginnerNotes(new Set(JSON.parse(raw)))
    } catch { /* ignore */ }
    setBeginnerNoteHydrated(true)
  }, [])
  const [allDone, setAllDone]               = useState(false)
  const [unlockAll, setUnlockAll]           = useState(false)   // codul 5 din intro: deblochează și butonul EiC / masa
  const [repeatGroup, setRepeatGroup] = useState(0)   // lecția (grupul) curentă din bara de navigare a panoului Repeat Lessons
  const rlBarRef = useRef<HTMLDivElement>(null)
  const symbolWrapRef = useRef<HTMLDivElement>(null)
  const [barEq, setBarEq] = useState<{ id: string; left: number } | null>(null)   // caseta de variante sub butonașul apăsat din bara de sus
  const rlFirstRef = useRef(true)
  const [showRepeatLessons, setShowRepeatLessons] = useState(false)   // panoul „Repeat Lessons” (în locul secțiunii Repeat de jos)
  const [showGamesMenu, setShowGamesMenu]   = useState(false)   // meniul „Jocuri ▾” din bara de sus (Joacă EiC2)
  const gamesMenuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!showGamesMenu) return
    const onDown = (e: PointerEvent) => { if (gamesMenuRef.current && !gamesMenuRef.current.contains(e.target as Node)) setShowGamesMenu(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowGamesMenu(false) }
    document.addEventListener('pointerdown', onDown); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [showGamesMenu])

  const [playingWord, setPlayingWord]       = useState<string | null>(null)
  // Coloana căreia îi aparține playingWord — necesar ca să nu se aprindă
  // vizual un cuvânt dintr-o altă coloană care are întâmplător același text
  // (ex. "the" poate apărea în mai multe lecții).
  const [playingColId, setPlayingColId]     = useState<string | null>(null)
  const [isPlayingRep, setIsPlayingRep]     = useState(false)
  // Câte treceri complete pe coloană în RE-PLAY curent — Omite apare după prima (ca stars >= 1)
  const [replayPassesDone, setReplayPassesDone] = useState(0)
  // true când RE-PLAY a fost oprit cu „Stop" (nu se deschide subjocul); „Skip" lasă false
  const replayStopRef = useRef(false)
  // Coloana (nivel:index) pe care ai ajuns întrerupând o alta cu un click: antrenamentul/repetarea
  // NU pornește singur pe ea, ci doar când apeși REPEAT.
  const [pausedColKey, setPausedColKey] = useState<string | null>(null)
  // Quick feedback: cât timp e activ, apăsarea oricărui simbol sau cuvânt (din orice coloană, chiar blocată)
  // redă doar acel element — fără selectarea coloanei, fără antrenament, fără stele/progres.
  // Pornește TRUE: butonul REPEAT (Easy) începe ca inactiv/estompat; coloanele lucrează în regim feedback până apeși REPEAT.
  const [quickFeedback, setQuickFeedback] = useState(true)
  // Easy: simplifică site-ul — în secțiunea „Repeat” rămâne un singur buton REPEAT (pulsează cât e activ);
  // când REPEAT e stins/estompat, coloanele trecute lucrează în regim de feedback.
  // Implicit DEZACTIVAT la intrarea pe site; rămâne activ doar dacă jucătorul l-a lăsat activat (persistă în localStorage).
  const [easyMode, setEasyMode] = useState(false)
  // Ref mereu la zi: rulările deja pornite (handleMainButton) citesc regimul curent, nu pe cel din momentul pornirii.
  const easyModeRef = useRef(false)
  easyModeRef.current = easyMode
  useEffect(() => {
    try { if (localStorage.getItem('eic-easy-mode') === '1') setEasyMode(true) } catch { /* ignore */ }
  }, [])
  // false pentru repetările pornite automat la navigare (click coloană, săgeți, bara de simboluri): rămân fără joc
  const replayOpensGameRef = useRef(true)
  // 0–100: cât din repetarea curentă (toate trecerile) a fost citit — umple butonul REPEAT/STOP
  const [replayProgress, setReplayProgress] = useState(0)
  const [poppingStarIndex, setPoppingStarIndex] = useState<number | null>(null)
  const [celebrating, setCelebrating]       = useState(false)
  const [freePracticeCount, setFreePracticeCount] = useState(0)
  // ── Zvâcnirea literei din capul coloanei (ex. coloana /a/ la start: 3× sunet + pulse)
  const [letterPulseId, setLetterPulseId] = useState<string | null>(null)
  // Megafonul lui Aik: scos din chenarul medalionului cât timp se AUDE sunetul simbolului din capul coloanei, apoi retras.
  const [megaphoneId, setMegaphoneId] = useState<string | null>(null)
  // Coloana „a”, prima deschidere: după a 2-a pronunțare a simbolului din cap,
  // butonul START pulsează și o mânuță 👉 din stânga lui pulsează odată cu el.
  // Dispare la apăsarea butonului sau când coloana pornește singură.
  const [startHintOn, setStartHintOn] = useState(false)
  // Nimic nu pornește singur: coloana și simbolul (ritualul Aik ×3) pornesc doar la START. startedColKey = coloana pornită de elev
  // (după START, repetările 2→5 curg singure până la steaua a 5-a, STOP le oprește); ritualRunning = Aik își spune sunetele.
  const [startedColKey, setStartedColKey] = useState<string | null>(null)
  const [ritualRunning, setRitualRunning] = useState(false)
  const letterPulseDoneRef = useRef<Set<string>>(new Set())

  // ── Level-scope celebration state ──
  const [levelCelebrating, setLevelCelebrating]   = useState(false)
  const [showLevelOverlay, setShowLevelOverlay]   = useState(false)
  // Overlay victorie: 'savor' = 3 s doar cupa mare + vulpea; 'list' = apare lista de succese,
  // cupa mare se micșorează în locul ei din listă, iar în locul ei apare „Next →".
  const [victoryPhase, setVictoryPhase]             = useState<'savor' | 'list'>('savor')
  const [cupLanded, setCupLanded]                   = useState(false)
  const victoryCupRef = useRef<HTMLDivElement>(null)
  const slotCupRef = useRef<HTMLSpanElement>(null)
  // Bulele Vulpii — config-ul jocului de baloane deschis după coloana curentă
  // (null = nu rulează). Avansul normal (deblocare coloană/nivel), calculat
  // în handleMainButton/handleStudiedButton, e ținut minte aici și rulat
  // abia când copilul termină/sare peste joc — vezi pendingAdvanceRef.
  const [buleleVulpiiConfig, setBuleleVulpiiConfig] = useState<BuleleVulpiiOverlayConfig | null>(null)
  const pendingAdvanceRef = useRef<(() => void) | null>(null)
  const [justRevealedIndex, setJustRevealedIndex] = useState<number | null>(null)

  // ── Vulpea de recompensă — chiar când o repetiție se termină cu succes,
  //   vulpița „pornește" de lângă coloană, merge la steaua tocmai câștigată, o
  //   apucă și o duce la cupa coloanei active; dacă acea stea a completat
  //   coloana, apucă apoi cupa coloanei și o cară/o varsă în cupa mare de
  //   nivel din sidebar (vezi MascotReward.tsx pentru cronologia completă).
  //   Cupele/stelele se actualizează oricum prin propriul state React — asta
  //   e doar „mesagerul" vizual, poziționat prin getBoundingClientRect pe
  //   elementele reale (steaua din listă, cupa coloanei, cupa mare),
  //   calculate o singură dată, în momentul în care se câștigă steaua. ──
  const { animation: mascotAnimation, startReward, stopReward: cancelMascotReward } = useMascotReward()
  const starRefs = useRef<Record<string, HTMLSpanElement | null>>({})
  const cupRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const bigCupRef = useRef<HTMLDivElement | null>(null)
  const colRefs = useRef<Record<string, HTMLDivElement | null>>({})   // coloanele din grilă — pentru derularea automată pe telefon
  // Coloana a cărei cupă e „golită" vizual chiar acum de vulpe, cât timp o
  // duce/o varsă în cupa mare — vezi .fill-cup.is-emptying în globals.css.
  // Progresul real (React state) rămâne 100%; doar acest flag temporar
  // schimbă înfățișarea cupei coloanei respective cât ține animația.
  const [emptyingColumnId, setEmptyingColumnId] = useState<string | null>(null)

  // ── Resetarea completă a jocului (buton + modal de confirmare) ──
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  // ── Viteza între cuvinte — ajustabilă prin slider, persistă în localStorage ──
  const [autoDelayMs, setAutoDelayMs] = useState(AUTO_DELAY_MS)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(AUTO_DELAY_KEY)
      if (saved) setAutoDelayMs(Number(saved))
    } catch { /* ignore */ }
  }, [])
  useEffect(() => {
    try { localStorage.setItem(AUTO_DELAY_KEY, String(autoDelayMs)) } catch { /* ignore */ }
  }, [autoDelayMs])

  // ── Cuvinte de exersat — un cuvânt apăsat individual de REVIEW_THRESHOLD
  //   ori ajunge automat aici, ca semn că pare dificil pentru cel care învață ──
  const [wordClickCounts, setWordClickCounts] = useState<Record<string, number>>({})
  // HYDRATION FIX (2026-08-30): asta era inițializat printr-un lazy
  // initializer care citea localStorage direct în useState(() => ...),
  // spre deosebire de restul stărilor din fișier (vezi autoDelayMs mai sus)
  // care toate încarcă din localStorage într-un useEffect după montare.
  // Efectul practic: pe server reviewWords era mereu [] (localStorage nu
  // există), dar la PRIMUL render pe client lazy-initializer-ul chiar citea
  // valoarea salvată dintr-o vizită anterioară — dacă exista vreun cuvânt
  // de exersat, acel prim render de client producea markup diferit de cel
  // trimis de server (blocul <div className="review-panel"> apărea doar pe
  // client), exact mismatch-ul din eroarea de hidratare. Aliniat acum la
  // același tipar cu celelalte: default gol, încărcare reală în useEffect.
  const [reviewWords, setReviewWords] = useState<{ word: string; colId: string; accent: Accent }[]>([])
  useEffect(() => {
    try {
      const raw = localStorage.getItem('eic-review-words')
      if (raw) setReviewWords(JSON.parse(raw))
    } catch { /* ignore */ }
  }, [])
  useEffect(() => {
    try { localStorage.setItem('eic-review-words', JSON.stringify(reviewWords)) } catch { /* ignore */ }
  }, [reviewWords])

  // ── Vulpea-asistent — coadă de mesaje declanșate de evenimentele jocului ──
  const [foxQueue, setFoxQueue] = useState<FoxTip[]>([])
  // Meniul lui Aik (Ce să fac acum? / Repetă sunetul / Am nevoie de ajutor) se deschide din butonul
  // HELP (tăblița de lemn de deasupra medalionului) — nu din medalion și nu la trecerea cursorului.
  const [helpMenuOpen, setHelpMenuOpen] = useState(false)
  useEffect(() => {
    if (!helpMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest('.aik-help')) return
      setHelpMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setHelpMenuOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [helpMenuOpen])
  const triggerFox = useCallback((text: string, mood?: FoxMood) => {
    setFoxQueue(q => [...q, { id: `${Date.now()}-${Math.random()}`, text, mood }])
  }, [])
  const dequeueFox = useCallback(() => setFoxQueue(q => q.slice(1)), [])

  const [hydrated, setHydrated] = useState(false)
  // ── intro-ul cu vulpea mare, la centru, care „zboară" apoi spre medalionul de sus
  //    (capul lui Aik din coloana activă) — vezi MascotIntro.tsx. Mesajele lui Aik
  //    (FoxTips) apar abia după aterizare. ──
  const [introDone, setIntroDone] = useState(false)
  const autoCancel  = useRef(false)
  // Holds a { pause } handle for whatever's currently speaking (Web Speech API),
  // so the cleanup/stop logic below can silence it instantly either way.
  const currentAudio = useRef<{ pause: () => void } | null>(null)

  // ── Warm up the speech-synthesis voice list so the first playWord() has it ready ──
  useEffect(() => { warmUpVoices() }, [])

  // ── Colorare reală per cuvânt — fetch batch la montare către /api/words,
  //   cu accentul de colorare corect per cuvânt (ALL_LESSON_WORD_ACCENTS,
  //   vezi comentariul de mai sus). Până când sosește răspunsul (sau dacă
  //   fetch-ul eșuează), MarkedWord rămâne fallback-ul vizual. ──
  const [wordNodes, setWordNodes] = useState<Record<string, RenderNode[]>>({})
  useEffect(() => {
    let cancelled = false
    fetch('/api/words', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words: ALL_LESSON_WORDS, accents: ALL_LESSON_WORD_ACCENTS }),
    })
      .then(res => res.json())
      .then((data: { results?: Record<string, RenderNode[]> }) => {
        if (!cancelled && data.results) setWordNodes(data.results)
      })
      .catch(() => { /* MarkedWord fallback rămâne activ */ })
    return () => { cancelled = true }
  }, [])

  // ── Restore progress from a previous visit ──
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = parseSavedProgress(raw) as Partial<SavedProgress>
        const lastLevel = LEVELS.length - 1
        const li = Math.min(Math.max(saved.levelIndex ?? 0, 0), lastLevel)
        const unlocked = LEVELS.map((_, i) => (saved.unlockedLevels?.[i] ?? i === 0))
        if (saved.levelIndex !== undefined) setLevelIndex(li)
        if (saved.unlockedLevels) setUnlockedLevels(unlocked)
        if (saved.colUnlocked) {
          // prima coloană a unui nivel deblocat e mereu deblocată (altfel, după eliminarea unei coloane, nivelul rămâne blocat)
          const cols = fitToLevels(saved.colUnlocked, (l, c) => l === 0 && c === 0)
          setColUnlocked(cols.map((row, i) => row.map((v, c) => v || (c === 0 && unlocked[i]))))
        }
        if (saved.starsEarned) setStarsEarned(fitToLevels(saved.starsEarned, () => 0).map(row => row.map(v => Math.min(v, REPS_PER_LESSON))))   // salvări vechi (5 stele/coloană) → plafonate la noul REPS_PER_LESSON
        if (saved.active !== undefined) {
          setActive(Math.min(Math.max(saved.active, 0), LEVELS[li].lessons.length - 1))
        }
        if (saved.allDone) setAllDone(saved.allDone)
      }
      // Cod din intro (tasta 5): toate nivelurile și coloanele sunt deblocate (stelele/allDone rămân neatinse)
      if (localStorage.getItem('eic-unlock-all') === '1') {
        setUnlockAll(true)
        setUnlockedLevels(LEVELS.map(() => true))
        setColUnlocked(LEVELS.map(lvl => lvl.lessons.map(() => true)))
      }
    } catch { /* ignore */ }
    // `hydrated` is real state (not a ref) on purpose: the save-effect below
    // is gated on it via its dependency array, so it only actually runs on
    // the render AFTER these restored values have landed — never on the
    // same pass, with the still-default values, which used to silently
    // overwrite a real saved progress with zeros every time this page
    // remounted (e.g. going home and back mid-lesson).
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      const toSave: SavedProgress = { levelIndex, unlockedLevels, colUnlocked, starsEarned, active, allDone, layout: LAYOUT_VERSION }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave))
    } catch { /* ignore */ }
  }, [hydrated, levelIndex, unlockedLevels, colUnlocked, starsEarned, active, allDone])

  // ── Reluare la revenire — exercițiul continuă singur de unde a rămas
  //   (coloana activă + stelele sunt deja restaurate mai sus; efectul de
  //   repetări automate pornește următoarea repetare). Un singur caz cere
  //   reparat: dacă utilizatorul a plecat în timpul jocului de baloane,
  //   avansul amânat (deblocarea coloanei/nivelului următor) s-a pierdut —
  //   îl refacem aici, o singură dată, imediat după restaurare. ──
  const resumedRef = useRef(false)
  useEffect(() => {
    if (!hydrated || resumedRef.current) return
    resumedRef.current = true
    if ((starsEarned[levelIndex]?.[active] ?? 0) < REPS_PER_LESSON) return
    const lvl = LEVELS[levelIndex]
    if (active + 1 < lvl.lessons.length) {
      if (colUnlocked[levelIndex][active + 1]) return
      setColUnlocked(prev => {
        const copy = prev.map(row => [...row])
        copy[levelIndex][active + 1] = true
        return copy
      })
      setActive(active + 1)
      return
    }
    // ultima coloană a nivelului, terminată, dar nivelul următor încă blocat
    const levelFinished = starsEarned[levelIndex].every(v => v >= REPS_PER_LESSON)
    const isLast = levelIndex === LEVELS.length - 1
    if (levelFinished && (isLast ? !allDone : !unlockedLevels[levelIndex + 1])) {
      if (isLast) setAllDone(true)
      setShowLevelOverlay(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated])

  // ── Salut doar la prima vizită; la reveniri vulpea nu mai spune nimic („Bine ai revenit" a fost scos) ──
  useEffect(() => {
    const seenBefore = (() => {
      try { return localStorage.getItem('eic-fox-seen') === '1' } catch { return false }
    })()
    if (!seenBefore) triggerFox('Salut! Sunt Aik și te ajut la lecție 🦊', 'greeting')
    try { localStorage.setItem('eic-fox-seen', '1') } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Leaving the column (or the level) mid-repetition also stops playback ──
  useEffect(() => {
    setCelebrating(false)
    setPoppingStarIndex(null)
    setFreePracticeCount(0)
  }, [active, levelIndex])

  useEffect(() => {
    return () => {
      autoCancel.current = true
      currentAudio.current?.pause()
    }
  }, [])

  // ── Overlay victorie: 3 secunde savurat, apoi lista de succese + zborul cupei în locul ei ──
  useEffect(() => {
    setVictoryPhase('savor'); setCupLanded(false)
    if (!showLevelOverlay) return
    const t = setTimeout(() => setVictoryPhase('list'), 3000)
    return () => clearTimeout(t)
  }, [showLevelOverlay])

  useEffect(() => {
    if (!showLevelOverlay || victoryPhase !== 'list') return
    const big = victoryCupRef.current, slot = slotCupRef.current
    if (!big || !slot || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setCupLanded(true); return }
    const a = big.getBoundingClientRect(), b = slot.getBoundingClientRect()
    const sc = b.height / (a.height || 1)
    const dx = (b.left + b.width / 2) - (a.left + a.width / 2)
    const dy = (b.top + b.height / 2) - (a.top + a.height / 2)
    const anim = big.animate(
      [{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx}px, ${dy}px) scale(${sc})` }],
      { duration: 900, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' },
    )
    anim.finished.then(() => setCupLanded(true)).catch(() => {})
    return () => anim.cancel()
  }, [showLevelOverlay, victoryPhase])

  // ── Overlay-ul de nivel e un modal pe tot ecranul — blocăm scroll-ul de fundal cât e deschis ──
  useEffect(() => {
    document.body.style.overflow = showLevelOverlay ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [showLevelOverlay])

  const level     = LEVELS[levelIndex]
  const lesson    = level.lessons[active]
  const visibleSymbolGroup = ALL_SYMBOLS.slice(selectedSymbolGroup * 4, selectedSymbolGroup * 4 + 4)
  // Telefon: bara arată doar grupul selectat (mare, între săgeți) și vecinii lui (mici, stânga/dreapta).
  const symbolGroupCount = Math.ceil(ALL_SYMBOLS.length / 4)
  const symbolGroupUnlocked = (g: number) =>
    ALL_SYMBOLS.slice(g * 4, g * 4 + 4).some(item => !!colUnlocked[item.levelIdx]?.[item.colIdx])
  // Săgețile și swipe-ul parcurg TOATE grupurile (și pe cele blocate, ca să le poți vedea);
  // doar butoanele/rândurile de grup blocate nu se pot alege prin click.
  // Lecțiile TERMINATE (toate cele 4 coloane cu toate stelele) pleacă de pe pagina de bază în „Repeat Lessons”.
  // Pe pagina de bază rămân doar grupurile neterminate (+ cel selectat acum, ca să nu dispară de sub ochii elevului).
  const groupFinished = (g: number) =>
    ALL_SYMBOLS.slice(g * 4, g * 4 + 4).every(it => (starsEarned[it.levelIdx]?.[it.colIdx] ?? 0) >= REPS_PER_LESSON)
  const finishedGroups = Array.from({ length: symbolGroupCount }, (_, g) => g).filter(groupFinished)
  const groupVisibleInBar = (g: number) => !groupFinished(g) || g === selectedSymbolGroup
  const neighborGroup = (dir: 1 | -1) => {
    for (let g = selectedSymbolGroup + dir; g >= 0 && g < symbolGroupCount; g += dir) if (!groupFinished(g)) return g
    return -1
  }
  const canGoPrevGroup = neighborGroup(-1) >= 0
  const canGoNextGroup = neighborGroup(1) >= 0
  // Pagina de bază arată TOATE coloanele netrecute (deblocate și blocate), una lângă alta, derulabile orizontal
  // pe calculator (grupate câte 4 pe lecție); pe telefon rămâne doar lecția selectată (celelalte sunt ascunse din CSS).
  const gridItems = ALL_SYMBOLS.map((item, idx) => ({ item, g: Math.floor(idx / 4), groupStart: idx % 4 === 0 })).filter(x => groupVisibleInBar(x.g))

  // Bara urmărește coloana de antrenat: când se schimbă coloana activă (avans, săgeți, click),
  // grupul ei devine grupul selectat (mare, la mijloc).
  useEffect(() => {
    const idx = ALL_SYMBOLS.findIndex(it => it.levelIdx === levelIndex && it.colIdx === active)
    if (idx >= 0) setSelectedSymbolGroup(Math.floor(idx / 4))
  }, [levelIndex, active])

  // Calculator: pagina derulează la rândul lecției selectate (la schimbarea ei).
  const gridFirstRef = useRef(true)
  useEffect(() => {
    const grid = document.querySelector<HTMLElement>('.lesson-grid')
    const first = grid?.querySelector<HTMLElement>(`[data-col-group="${selectedSymbolGroup}"]`)
    if (!grid || !first || window.matchMedia('(max-width: 720px)').matches) return
    const smooth = !gridFirstRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    gridFirstRef.current = false
    first.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: smooth ? 'smooth' : 'auto' })   // lecțiile sunt una sub alta: pagina derulează vertical la lecția selectată
  }, [selectedSymbolGroup, hydrated])

  // Calculator: rotița mouse-ului derulează banda de simboluri orizontal (altfel nu se putea parcurge).
  useEffect(() => {
    const bar = symbolBarRef.current
    if (!bar) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || bar.scrollWidth <= bar.clientWidth) return
      e.preventDefault()
      bar.scrollLeft += e.deltaY
    }
    bar.addEventListener('wheel', onWheel, { passive: false })
    return () => bar.removeEventListener('wheel', onWheel)
  }, [])

  // Banda de simboluri se derulează liber; când grupul selectat se schimbă (click, săgeți, avans de
  // lecție) îl aducem la mijloc. Derularea manuală NU schimbă selecția.
  useEffect(() => {
    const bar = symbolBarRef.current
    const btn = bar?.querySelector<HTMLElement>(`[data-symbol-group="${selectedSymbolGroup}"]`)
    if (!bar || !btn) return
    const smooth = !symbolBarFirstRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    symbolBarFirstRef.current = false
    bar.scrollTo({ left: Math.max(0, btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2), behavior: smooth ? 'smooth' : 'auto' })
  }, [selectedSymbolGroup])

  // Alegerea unui grup nou (buton, săgeți, swipe): prima coloană deblocată din grup devine
  // coloana activă (mare, sus), iar celelalte trei stau mici dedesubt. Dacă grupul conține deja
  // coloana activă, rămâne ea. Coloana nouă se activează ca la selectarea unui simbol
  // (fără start automat dacă ai întrerupt o coloană; antrenamentul pornește la REPEAT).
  const selectSymbolGroup = (n: number, allowLocked = false) => {
    if (n === selectedSymbolGroup || n < 0 || n >= symbolGroupCount || (!allowLocked && !symbolGroupUnlocked(n))) return
    const items = ALL_SYMBOLS.slice(n * 4, n * 4 + 4)
    setSelectedSymbolGroup(n)
    if (items.some(it => it.levelIdx === levelIndex && it.colIdx === active)) return
    const first = items.find(it => !!colUnlocked[it.levelIdx]?.[it.colIdx])
    if (first) selectSymbol(first.levelIdx, first.colIdx)
  }
  // dir: 1 = grupul următor, -1 = grupul anterior (săgeți sau swipe)
  const goSymbolGroup = (dir: 1 | -1) => { const g = neighborGroup(dir); if (g >= 0) selectSymbolGroup(g, true) }
  // Panoul Repeat Lessons: bara lui proprie (separată de cea din pagina de bază). Apăsarea pe butonul unui grup
  // sau pe săgeți mută lecția curentă a panoului cu o unitate (un grup de 4); lista și banda se derulează la ea.
  const goRepeatGroup = (dir: 1 | -1) => {
    const i = finishedGroups.indexOf(repeatGroup)
    const next = finishedGroups[Math.min(finishedGroups.length - 1, Math.max(0, i + dir))]
    if (next !== undefined) setRepeatGroup(next)
  }
  useEffect(() => {
    if (!showRepeatLessons) return
    const first = rlFirstRef.current
    rlFirstRef.current = false
    const bar = rlBarRef.current
    const btn = bar?.querySelector<HTMLElement>(`[data-rl-group="${repeatGroup}"]`)
    if (bar && btn) bar.scrollTo({ left: Math.max(0, btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2), behavior: first ? 'auto' : 'smooth' })
    const t = window.setTimeout(() => document.getElementById(`rl-group-${repeatGroup}`)?.scrollIntoView({ behavior: first ? 'auto' : 'smooth', block: 'start' }), 0)
    return () => window.clearTimeout(t)
  }, [showRepeatLessons, repeatGroup])
  // Swipe stânga/dreapta pe linia de simboluri și pe coloane (doar telefon):
  // deget spre stânga → grupul următor; spre dreapta → grupul anterior.
  const swipeProps = {
    onTouchStart: (e: ReactTouchEvent) => {
      const t = e.touches[0]
      swipeStartRef.current = t ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: ReactTouchEvent) => {
      const st = swipeStartRef.current
      swipeStartRef.current = null
      const t = e.changedTouches[0]
      if (!st || !t || !window.matchMedia('(max-width: 720px)').matches) return
      const dx = t.clientX - st.x, dy = t.clientY - st.y
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return   // doar mișcare clar orizontală
      goSymbolGroup(dx < 0 ? 1 : -1)
    },
    onTouchCancel: () => { swipeStartRef.current = null },
  }

  // Declanșează OnboardingSoundIntro prima dată când o lecție (deblocată)
  // devine activă și n-a fost încă văzută. Nu rulează pentru lecții
  // blocate — abia când elevul chiar ajunge la ea.
  useEffect(() => {
    if (!introHydrated) return
    if (!lesson) return
    if (!colUnlocked[levelIndex]?.[active]) return
    if (seenIntros.has(lesson.id)) return
    setIntroLesson(lesson)
  }, [introHydrated, lesson, active, levelIndex, colUnlocked, seenIntros])

  const handleIntroComplete = useCallback(() => {
    if (!introLesson) return
    setSeenIntros(prev => {
      const next = new Set(prev)
      next.add(introLesson.id)
      try { localStorage.setItem(SOUND_INTRO_SEEN_KEY, JSON.stringify([...next])) } catch { /* ignore */ }
      return next
    })
    setIntroLesson(null)
  }, [introLesson])

  // Declanșează nota "beginner" prima dată când o lecție cu `beginnerNote`
  // (deblocată) devine activă. Așteaptă ca OnboardingSoundIntro să nu mai
  // fie pe ecran (introLesson === null) — două mesaje simultan ar fi
  // aglomerat, nu blocant unul pentru celălalt altfel.
  useEffect(() => {
    if (!beginnerNoteHydrated) return
    if (!lesson?.beginnerNote) return
    if (introLesson) return
    if (!colUnlocked[levelIndex]?.[active]) return
    if (seenBeginnerNotes.has(lesson.id)) return

    triggerFox(lesson.beginnerNote, 'hint')
    setSeenBeginnerNotes(prev => {
      const next = new Set(prev)
      next.add(lesson.id)
      try { localStorage.setItem(BEGINNER_NOTE_SEEN_KEY, JSON.stringify([...next])) } catch { /* ignore */ }
      return next
    })
  }, [beginnerNoteHydrated, lesson, introLesson, active, levelIndex, colUnlocked, seenBeginnerNotes, triggerFox])

  const earned    = starsEarned[levelIndex][active]
  const hasTrophy = earned >= REPS_PER_LESSON

  const levelStars    = starsEarned[levelIndex]
  const totalLevelStars = levelStars.reduce((a, b) => a + b, 0)
  const maxLevelStars   = level.lessons.length * REPS_PER_LESSON
  const levelMastered   = totalLevelStars >= maxLevelStars
  const progressPct     = Math.round((totalLevelStars / maxLevelStars) * 100)

  const isLastLevel = levelIndex === LEVELS.length - 1
  const nextLevel   = !isLastLevel ? LEVELS[levelIndex + 1] : null

  // ── Un nivel e „terminat" dacă toate cele 4 coloane ale lui au 5 stele —
  //   calculat direct din starsEarned, NU din compararea cu levelIndex
  //   curent, tocmai ca să rămână corect și atunci când utilizatorul se
  //   întoarce să revadă un nivel mai vechi (vezi visitLevel mai jos):
  //   levelIndex arată ce se VEDE acum pe ecran, nu neapărat cât de departe
  //   a ajuns utilizatorul. ──
  const isLevelDone = useCallback((i: number) => (
    LEVELS[i].lessons.every((_, ci) => starsEarned[i][ci] >= REPS_PER_LESSON)
  ), [starsEarned])

  // The single locked column right after the active one — the one that's
  // "about to be offered". Progression is strictly linear so at most one
  // column ever carries this state.
  const nextUpIndex = colUnlocked[levelIndex].findIndex((u, i) => !u && (i === 0 || colUnlocked[levelIndex][i - 1]))

  // ── playWord — simplificat, fără urmărire boundary/fallback pe litere.
  //   Tot butonul cuvântului se mărește proporțional (vezi CSS
  //   .lesson-word.is-playing) cât timp e activ; nimic nu mai avansează
  //   progresiv pe litere în timp ce vorbește vocea. ──
  const playWord = useCallback(async (word: string, colId: string, accent: Accent = 'en-US') => {
    setPlayingWord(word)
    setPlayingColId(colId)
    try {
      const { promise, stop } = speakWord(word, { accent })
      currentAudio.current = { pause: stop }
      await promise
      if (currentAudio.current?.pause === stop) currentAudio.current = null
    } catch { /* ignore */ }
    setPlayingWord(null)
    setPlayingColId(null)
  }, [])

  // ── Plays every word in a column exactly once, in order, cu pauza dintre
  //   cuvinte controlată de slider-ul de viteză (autoDelayMs) și accentul
  //   fiecărui cuvânt rezolvat individual (word.accent > lesson.accent). ──
  const playColumnOnce = useCallback(async (l: Lesson, onWordDone?: (wi: number) => void) => {
    for (let wi = 0; wi < l.words.length; wi++) {
      if (autoCancel.current) break
      await playWord(l.words[wi].text, l.id, resolveAccent(l.words[wi], l))
      if (autoCancel.current) break
      onWordDone?.(wi)
      if (wi < l.words.length - 1) {
        await new Promise(res => setTimeout(res, autoDelayMs))
      }
    }
  }, [playWord, autoDelayMs])

  // ── Main button: one press = one repetition of the active column. La a
  //    5-a repetiție reușită, coloana avansează SINGURĂ spre următoarea
  //    (fără butonul „Continuă" — regula 4), iar când tot nivelul e
  //    masterizat, apare overlay-ul de nivel. ──
  const handleMainButton = useCallback(async () => {
    if (isPlayingRep) return

    if (showLevelOverlay) {
      setShowLevelOverlay(false)
      setLevelCelebrating(false)
      {
        const g = selectedSymbolGroup
        const gItems = ALL_SYMBOLS.slice(g * 4, g * 4 + 4)
        if (gItems.length && gItems.every(it => (starsEarned[it.levelIdx]?.[it.colIdx] ?? 0) >= REPS_PER_LESSON)) flyGridToBar(g)
      }
      if (nextLevel) {
        const next = levelIndex + 1
        setUnlockedLevels(prev => {
          if (prev[next]) return prev
          const copy = [...prev]; copy[next] = true; return copy
        })
        setColUnlocked(prev => {
          if (prev[next][0]) return prev
          const copy = prev.map(row => [...row])
          copy[next][0] = true
          return copy
        })
        setLevelIndex(next)
        setActive(0)
        setJustRevealedIndex(0)
        setTimeout(() => setJustRevealedIndex(null), REVEAL_MS)
      } else if (allDone) {
        // Ultima lecție terminată: parcursul e complet → pagina de lucru (EiC).
        // Progresul (allDone) e deja salvat în localStorage de efectul de persistare.
        router.push('/masa')
      }
      return
    }

    autoCancel.current = false
    setIsPlayingRep(true)
    await playColumnOnce(lesson)
    setIsPlayingRep(false)
    if (autoCancel.current) return

    // Already mastered — this is just a free practice replay, no star/trophy changes,
    // but the button keeps counting 1→5→1… so it still feels like a game, not a dead end.
    if (starsEarned[levelIndex][active] >= REPS_PER_LESSON) {
      setFreePracticeCount(c => c + 1)
      return
    }

    // Easy: coloana rulează O SINGURĂ DATĂ și se socotește parcursă (ca la a 5-a repetare): de aici tot restul —
    // stele, vulpea cu cupa, jocul, avansul — e identic cu jocul standard.
    const newCount = easyModeRef.current ? REPS_PER_LESSON : Math.min(starsEarned[levelIndex][active] + 1, REPS_PER_LESSON)
    setPoppingStarIndex(newCount - 1)
    setTimeout(() => setPoppingStarIndex(null), POP_DURATION_MS)
    triggerFox('Bravo, o stea în plus! 🌟', 'celebrate')
    playStarChime()

    const updatedLevelStars = levelStars.map((v, idx) => (idx === active ? newCount : v))
    setStarsEarned(prev => prev.map((row, li) => (li === levelIndex ? updatedLevelStars : row)))

    const columnIsComplete = newCount === REPS_PER_LESSON

    // ── Vulpea de recompensă: pornește din poziția reală a stelei tocmai
    //   câștigate, a cupei coloanei active și a cupei mari, citite chiar
    //   acum prin getBoundingClientRect — un singur calcul, nu o urmărire
    //   continuă. Dacă din orice motiv unul dintre elemente nu e încă
    //   montat, sărim peste efectul vizual fără să blocăm restul logicii
    //   (stelele/cupele se actualizează oricum, prin state-ul React de mai
    //   sus). Cât timp vulpea cară cupa coloanei spre cupa mare (doar la
    //   coloana completă), acea cupă e marcată `emptying` — vezi
    //   .fill-cup.is-emptying în globals.css — sincronizat cu timpii din
    //   MascotReward.tsx (apucarea cupei la 2300ms, overlay-ul dispare la
    //   6000ms). ──
    const starEl    = starRefs.current[`${lesson.id}-${newCount - 1}`]
    const columnCup = cupRefs.current[lesson.id]
    const bigCup    = bigCupRef.current
    if (starEl && columnCup && bigCup) {
      startReward({
        starElement: starEl,
        columnCupElement: columnCup,
        bigCupElement: bigCup,
        columnIsComplete,
        starColor: lesson.color,
      })
      if (columnIsComplete) {
        const completingColumnId = lesson.id
        setTimeout(() => setEmptyingColumnId(completingColumnId), 2300)
        setTimeout(() => setEmptyingColumnId(cur => (cur === completingColumnId ? null : cur)), 6000)
      }
    }

    if (columnIsComplete) {
      setCelebrating(true)

      const completingLevelIndex = levelIndex
      const completingActive = active
      const completingLevel = level
      const completingIsLastLevel = isLastLevel

      // ── Avansul normal (deblocare coloană/nivel), amânat până termină/sare
      //    peste Bulele Vulpii — vezi pendingAdvanceRef mai jos. ──
      const advance = () => {
        const isLastColumn = completingActive + 1 >= completingLevel.lessons.length
        if (!isLastColumn) {
          setColUnlocked(prev => {
            if (prev[completingLevelIndex][completingActive + 1]) return prev
            const copy = prev.map(row => [...row])
            copy[completingLevelIndex][completingActive + 1] = true
            return copy
          })
          setJustRevealedIndex(completingActive + 1)
          setTimeout(() => setJustRevealedIndex(null), REVEAL_MS)
          triggerFox('S-a deschis o coloană nouă!', 'celebrate')
          setActive(completingActive + 1)
        }

        // Every column in the level mastered → a full-screen overlay celebrates
        // the level with its own beautiful cup, then either the next level
        // unlocks or, on the final level, the whole journey is done.
        if (updatedLevelStars.every(v => v >= REPS_PER_LESSON)) {
          setLevelCelebrating(true)
          setShowLevelOverlay(true)
          playLevelFanfare()
          setTimeout(() => setLevelCelebrating(false), LEVEL_POP_MS)
          if (completingIsLastLevel) setAllDone(true)
        }
      }

      // ── Bulele Vulpii — după fiecare coloană terminată, jocul de baloane
      //    pentru sunetul tocmai încheiat (1-2 sunete anterioare ca
      //    distractori, sunetul următor din parcurs ca al 4-lea buton).
      //    PROPUNERE ne-confirmată încă: distractorii sunt pur și simplu
      //    ultimele până la 2 coloane parcurse înaintea celei curente, NU
      //    cele mai greșite real (nimic nu urmărește asta încă). ──
      pendingAdvanceRef.current = advance
      const flatIdx = flatIndexOf(completingLevelIndex, completingActive)
      setBuleleVulpiiConfig({
        lesson,
        distractorLessons: FLAT_LESSONS.slice(Math.max(0, flatIdx - 2), flatIdx).reverse(),
        nextLesson: FLAT_LESSONS[flatIdx + 1] ?? null,
        fromRect: foxOrigin(),
      })
    }
  }, [isPlayingRep, showLevelOverlay, nextLevel, allDone, router, levelIndex, active, level, lesson, levelStars, starsEarned, selectedSymbolGroup, playColumnOnce, isLastLevel, triggerFox, startReward])

  // ── Buton „Știu deja acest sunet" — sare direct la 5 stele, fără să mai
  //   redea audio, și avansează coloana la fel ca handleMainButton. ──
  //   „Omite" (după prima repetare) folosește același handler: oprește
  //   repetarea automată în curs (dacă e una) și trece direct la jocul
  //   dintre coloane. ──
  const handleStudiedButton = useCallback(() => {
    if (starsEarned[levelIndex][active] >= REPS_PER_LESSON || buleleVulpiiConfig) return
    autoCancel.current = true
    currentAudio.current?.pause()

    const newCount = REPS_PER_LESSON
    const updatedLevelStars = levelStars.map((v, idx) => (idx === active ? newCount : v))
    setStarsEarned(prev => prev.map((row, li) => (li === levelIndex ? updatedLevelStars : row)))

    const completingLevelIndex = levelIndex
    const completingActive = active
    const completingLevel = level
    const completingIsLastLevel = isLastLevel

    const advance = () => {
      const isLastColumn = completingActive + 1 >= completingLevel.lessons.length
      if (!isLastColumn) {
        setColUnlocked(prev => {
          if (prev[completingLevelIndex][completingActive + 1]) return prev
          const copy = prev.map(row => [...row])
          copy[completingLevelIndex][completingActive + 1] = true
          return copy
        })
        setJustRevealedIndex(completingActive + 1)
        setTimeout(() => setJustRevealedIndex(null), REVEAL_MS)
        triggerFox('S-a deschis o coloană nouă!', 'celebrate')
        setActive(completingActive + 1)
      }

      if (updatedLevelStars.every(v => v >= REPS_PER_LESSON)) {
        setLevelCelebrating(true)
        setShowLevelOverlay(true)
        playLevelFanfare()
        setTimeout(() => setLevelCelebrating(false), LEVEL_POP_MS)
        if (completingIsLastLevel) setAllDone(true)
      }
    }

    // Bulele Vulpii și aici — "Știu deja acest sunet" tot completează
    // coloana, deci tot declanșează jocul (de discutat dacă vrei ca acest
    // buton să rămână un skip real, fără minijoc).
    pendingAdvanceRef.current = advance
    const flatIdx = flatIndexOf(completingLevelIndex, completingActive)
    setBuleleVulpiiConfig({
      lesson,
      distractorLessons: FLAT_LESSONS.slice(Math.max(0, flatIdx - 2), flatIdx).reverse(),
      nextLesson: FLAT_LESSONS[flatIdx + 1] ?? null,
      fromRect: foxOrigin(),
    })
  }, [buleleVulpiiConfig, starsEarned, levelIndex, active, levelStars, level, lesson, isLastLevel, triggerFox])

  // ── RE-PLAY — după ce omul a absolvit coloana ȘI subjocul (stele pline, jocul închis),
  //   poate rejuca coloana (REPS_PER_LESSON repetări automate) și apoi subjocul.
  //   Nu atinge progresul: nu acordă stele, nu deblochează nimic (pendingAdvanceRef = null). ──
  const handleReplay = useCallback(async (opts?: { openGame?: boolean }) => {
    if (isPlayingRep || buleleVulpiiConfig || showLevelOverlay || introLesson) return
    if (starsEarned[levelIndex][active] < REPS_PER_LESSON) return
    const replayLesson = lesson
    const flatIdx = flatIndexOf(levelIndex, active)
    autoCancel.current = false
    replayStopRef.current = false
    replayOpensGameRef.current = opts?.openGame !== false
    setReplayPassesDone(0)
    setReplayProgress(0)
    setIsPlayingRep(true)
    const nWords = Math.max(1, replayLesson.words.length)
    // Easy: coloana rulează O SINGURĂ DATĂ și la RE-PLAY (nu de REPS_PER_LESSON ori)
    const passes = easyModeRef.current ? 1 : REPS_PER_LESSON
    for (let r = 0; r < passes; r++) {
      await playColumnOnce(replayLesson, (wi) =>
        setReplayProgress(((r * nWords + wi + 1) / (passes * nWords)) * 100))
      if (autoCancel.current) break
      setReplayPassesDone(r + 1) // după prima redare a coloanei → Omite (identic cu stars >= 1)
      if (r < passes - 1) await new Promise(res => setTimeout(res, REPLAY_GAP_MS))
      if (autoCancel.current) break
    }
    setIsPlayingRep(false)
    setReplayPassesDone(0)
    setReplayProgress(0)
    // Stop în timpul RE-PLAY: oprește tot, fără subjoc.
    if (replayStopRef.current || !replayOpensGameRef.current) {
      replayStopRef.current = false
      return
    }
    // Skip în timpul RE-PLAY: oprește restul repetărilor și tot trece la subjoc
    // (ca „Omite" de la prima deblocare → jocul dintre coloane).
    pendingAdvanceRef.current = null
    setBuleleVulpiiConfig({
      lesson: replayLesson,
      distractorLessons: FLAT_LESSONS.slice(Math.max(0, flatIdx - 2), flatIdx).reverse(),
      nextLesson: FLAT_LESSONS[flatIdx + 1] ?? null,
      fromRect: foxOrigin(),
    })
  }, [isPlayingRep, buleleVulpiiConfig, showLevelOverlay, introLesson, starsEarned, levelIndex, active, lesson, playColumnOnce])

  // ── Omite în secțiunea RE-PLAY: oprește audio-ul / bucla; handleReplay
  //   termină și deschide subjocul (vezi mai sus). ──
  const handleReplayOmite = useCallback(() => {
    if (!isPlayingRep) return
    autoCancel.current = true
    currentAudio.current?.pause()
    letterSoundStopRef.current?.()
  }, [isPlayingRep])

  // ── STOP: oprește audio-ul și bucla, NU deschide subjocul și NU lasă coloana să repornească
  //   singură (antrenamentul automat sare peste o coloană „în pauză"); rularea reia doar la
  //   START sau REPEAT, care scot coloana din pauză. ──
  const handleReplayStop = useCallback(() => {
    if (!isPlayingRep) return
    replayStopRef.current = true
    setPausedColKey(`${levelIndex}:${active}`)
    autoCancel.current = true
    currentAudio.current?.pause()
    letterSoundStopRef.current?.()
  }, [isPlayingRep, levelIndex, active])

  // ── PLAY: duce la joc (Bulele Vulpii). În timpul repetării oprește bucla
  //   (handleReplay deschide apoi jocul); în repaus deschide jocul direct.
  //   Nu atinge progresul (pendingAdvanceRef = null). ──
  const handleReplayPlay = useCallback(() => {
    if (buleleVulpiiConfig || showLevelOverlay || introLesson) return
    if (isPlayingRep) { replayOpensGameRef.current = true; handleReplayOmite(); return }
    if (starsEarned[levelIndex][active] < REPS_PER_LESSON) return
    const flatIdx = flatIndexOf(levelIndex, active)
    autoCancel.current = true
    currentAudio.current?.pause()
    letterSoundStopRef.current?.()
    pendingAdvanceRef.current = null
    setBuleleVulpiiConfig({
      lesson,
      distractorLessons: FLAT_LESSONS.slice(Math.max(0, flatIdx - 2), flatIdx).reverse(),
      nextLesson: FLAT_LESSONS[flatIdx + 1] ?? null,
      fromRect: foxOrigin(),
    })
  }, [buleleVulpiiConfig, showLevelOverlay, introLesson, isPlayingRep, handleReplayOmite, starsEarned, levelIndex, active, lesson])

  // RE-PLAY automat după navigare: se armează doar dacă ținta e o coloană
  //   deja terminată; useEffect-ul de mai jos pornește apoi handleReplay.
  const pendingAutoReplayRef = useRef(false)
  const armAutoReplay = useCallback((li: number, ci: number) => {
    if ((starsEarned[li]?.[ci] ?? 0) >= REPS_PER_LESSON) pendingAutoReplayRef.current = true
  }, [starsEarned])

  // autoReplay=true doar la click (nu la hover, ca să nu pornească audio din trecerea mouse-ului)
  // Click pe altă coloană în timp ce una rulează: oprește coloana care rulează
  //   (fără joc), activează coloana nouă și, dacă e terminată, o repetă automat.
  //   Hover-ul (autoReplay=false) nu întrerupe niciodată o redare în curs.
  const selectColumn = useCallback((i: number, autoReplay = false) => {
    if (!colUnlocked[levelIndex][i] || i === active) return
    // „Întrerupere" = o coloană e în antrenament/repetare (rulează sau așteaptă următoarea trecere)
    const interrupting = isPlayingRep || (starsEarned[levelIndex]?.[active] ?? 0) < REPS_PER_LESSON
    if (isPlayingRep) {
      if (!autoReplay) return
      replayStopRef.current = true
      autoCancel.current = true
      currentAudio.current?.pause()
      letterSoundStopRef.current?.()
      setReplayProgress(0)
    }
    setActive(i)
    if (autoReplay) {
      if (interrupting) setPausedColKey(`${levelIndex}:${i}`)   // fără joc, fără start automat
      else armAutoReplay(levelIndex, i)
    }
  }, [isPlayingRep, colUnlocked, levelIndex, active, starsEarned, armAutoReplay])

  // ── Selectare simbol din bara superioară (toate simbolurile, inclusiv
  //   blocate vizibile). Doar cele deblocate pot fi selectate. Oprește
  //   redarea anterioară și schimbă coloana activă, fără să pornească
  //   automat antrenamentul sau RE-PLAY-ul. Pentru o coloană neterminată,
  //   butonul REPEAT rămâne disponibil pentru pornire manuală.
  //   Nu atinge colUnlocked / starsEarned. ──
  const selectSymbol = useCallback((levelIdx: number, colIdx: number) => {
    if (!colUnlocked[levelIdx]?.[colIdx]) return
    // Oprește orice redare în curs și anulează orice RE-PLAY în așteptare.
    if (isPlayingRep) replayStopRef.current = true
    pendingAutoReplayRef.current = false
    autoCancel.current = true
    currentAudio.current?.pause()
    cancelMascotReward()
    setEmptyingColumnId(null)
    const alreadySelected = levelIdx === levelIndex && colIdx === active
    if (!alreadySelected) {
      setLevelIndex(levelIdx)
      setActive(colIdx)
    }
    // Blochează pornirea automată; elevul pornește manual din REPEAT.
    setPausedColKey(`${levelIdx}:${colIdx}`)
  }, [colUnlocked, levelIndex, active, isPlayingRep, cancelMascotReward])

  useEffect(() => {
    if (!pendingAutoReplayRef.current) return
    if (isPlayingRep || buleleVulpiiConfig || showLevelOverlay || introLesson) return
    if ((starsEarned[levelIndex]?.[active] ?? 0) < REPS_PER_LESSON) return
    // Coloană oprită cu STOP (sau întreruptă cu click): nu repornește singură, doar la START/REPEAT.
    if (pausedColKey === `${levelIndex}:${active}`) { pendingAutoReplayRef.current = false; return }
    pendingAutoReplayRef.current = false
    void handleReplay({ openGame: false })   // pornit automat la navigare: doar repetă, nu duce la joc
  }, [levelIndex, active, isPlayingRep, buleleVulpiiConfig, showLevelOverlay, introLesson, starsEarned, handleReplay, pausedColKey])

  // ── Coloană abandonată: dacă elevul intră într-o coloană deblocată, pornită dar neterminată (1…REPS-1 stele),
  //   ea e tratată ca o coloană proaspăt deblocată — stelele revin la 0, apare START (săgeata pulsează ca de obicei)
  //   și exercițiul reîncepe de la capăt (Aik își spune sunetele ×3). Reluarea după reload nu intră aici. ──
  const prevColRef = useRef<string | null>(null)
  useEffect(() => {
    if (!hydrated) return
    const key = `${levelIndex}:${active}`
    if (prevColRef.current === null) { prevColRef.current = key; return }
    if (prevColRef.current === key) return
    prevColRef.current = key
    const st = starsEarned[levelIndex]?.[active] ?? 0
    if (st > 0 && st < REPS_PER_LESSON && colUnlocked[levelIndex]?.[active]) {
      setStarsEarned(prev => prev.map((row, li) => (li === levelIndex ? row.map((v, ci) => (ci === active ? 0 : v)) : row)))
      setStartedColKey(null)
      setPausedColKey(null)
    }
  }, [hydrated, levelIndex, active, starsEarned, colUnlocked])

  // ── "Hover intent" — la trecerea rapidă a mouse-ului peste mai multe
  //   coloane (spre ex. când cursorul doar traversează grila spre alt
  //   punct), nu vrem să se activeze fiecare coloană atinsă în trecere,
  //   ca senzația să fie lină, nu sacadată. Se activează doar coloana pe
  //   care mouse-ul chiar se oprește (110ms), iar plecarea anulează timer-ul. ──
  const hoverIntentRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hoverSelectColumn = useCallback((i: number) => {
    if (hoverIntentRef.current) clearTimeout(hoverIntentRef.current)
    hoverIntentRef.current = setTimeout(() => selectColumn(i), 110)
  }, [selectColumn])
  const cancelHoverSelectColumn = useCallback(() => {
    if (hoverIntentRef.current) { clearTimeout(hoverIntentRef.current); hoverIntentRef.current = null }
  }, [])
  useEffect(() => () => { if (hoverIntentRef.current) clearTimeout(hoverIntentRef.current) }, [])

  // ── Permite să revii la un nivel deja deblocat (curent sau terminat),
  //   ca să revezi coloanele lui — fără să atingi progresul (colUnlocked,
  //   starsEarned rămân neschimbate; doar „ce se vede" se mută). ──
  const visitLevel = useCallback((i: number) => {
    if (isPlayingRep || !unlockedLevels[i] || i === levelIndex) return
    autoCancel.current = true
    currentAudio.current?.pause()
    cancelMascotReward()
    setEmptyingColumnId(null)
    setLevelIndex(i)
    const firstUnlockedCol = colUnlocked[i].findIndex(Boolean)
    const targetCol = firstUnlockedCol === -1 ? 0 : firstUnlockedCol
    setActive(targetCol)
    armAutoReplay(i, targetCol)
  }, [isPlayingRep, unlockedLevels, levelIndex, colUnlocked, cancelMascotReward, armAutoReplay])

  // ── Navigare lecție anterioară / următoare (săgeți pe ecran + tastele ←/→).
  //   Merge în ordinea plată a parcursului (FLAT_LESSONS), peste granița
  //   dintre niveluri. Ținta trebuie să fie deja deblocată — nu sare peste
  //   deblocări și nu atinge progresul (doar mută „ce se vede"). ──
  const stepTarget = useCallback((dir: 1 | -1): { li: number; ci: number } | null => {
    // Săgețile comută între LECȚII (= pagina cu coloanele unui nivel), nu între coloane.
    const li = levelIndex + dir
    if (li < 0 || li >= LEVELS.length || !unlockedLevels[li]) return null
    const firstUnlockedCol = colUnlocked[li]?.findIndex(Boolean) ?? -1
    return { li, ci: firstUnlockedCol === -1 ? 0 : firstUnlockedCol }
  }, [levelIndex, unlockedLevels, colUnlocked])

  const stepLesson = useCallback((dir: 1 | -1) => {
    if (isPlayingRep || showLevelOverlay || introLesson || buleleVulpiiConfig) return
    const tgt = stepTarget(dir)
    if (!tgt) return
    autoCancel.current = true
    currentAudio.current?.pause()
    cancelMascotReward()
    setEmptyingColumnId(null)
    if (tgt.li !== levelIndex) setLevelIndex(tgt.li)
    setActive(tgt.ci)
    armAutoReplay(tgt.li, tgt.ci)
  }, [isPlayingRep, showLevelOverlay, introLesson, buleleVulpiiConfig, stepTarget, levelIndex, cancelMascotReward, armAutoReplay])

  const repeatLabel = isPlayingRep
    ? <><span aria-hidden="true">■</span> STOP</>
    : <>GO ON <span aria-hidden="true" style={{ fontSize: '.5em' }}><PlayTri /></span></>   // după START (stars > 0), butonul principal se numește GO ON (nu REPEAT); săgeata ▶ vine DUPĂ text și e de 2× mai mică (.5em)

  // ── NEXT: următoarea coloană (la ultima coloană a nivelului → prima coloană
  //   deblocată din nivelul următor). Oprește repetarea în curs fără să deschidă
  //   subjocul. Nu atinge progresul. ──
  const nextColumnTarget = useCallback((): { li: number; ci: number } | null => {
    const nc = active + 1
    if (nc < level.lessons.length) return colUnlocked[levelIndex]?.[nc] ? { li: levelIndex, ci: nc } : null
    return stepTarget(1)
  }, [active, level, colUnlocked, levelIndex, stepTarget])

  const handleNextColumn = useCallback(() => {
    if (buleleVulpiiConfig || showLevelOverlay || introLesson) return
    const tgt = nextColumnTarget()
    if (!tgt) return
    if (isPlayingRep) replayStopRef.current = true   // fără subjoc după oprire
    autoCancel.current = true
    currentAudio.current?.pause()
    letterSoundStopRef.current?.()
    cancelMascotReward()
    setEmptyingColumnId(null)
    if (tgt.li !== levelIndex) setLevelIndex(tgt.li)
    setActive(tgt.ci)
    armAutoReplay(tgt.li, tgt.ci)
  }, [buleleVulpiiConfig, showLevelOverlay, introLesson, nextColumnTarget, isPlayingRep, levelIndex, cancelMascotReward, armAutoReplay])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      stepLesson(e.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stepLesson])

  // ── Cod din intro: tasta 5, apăsată cât rulează MascotIntro, deblochează toate
  //    nivelurile și coloanele. Setează `eic-unlock-all` (citit la restaurarea
  //    progresului, deci rămâne valabil și la următoarele vizite) și aplică
  //    imediat starea. Stelele/allDone rămân neatinse. ──
  useEffect(() => {
    if (introDone) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '5' || e.repeat) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      try { localStorage.setItem('eic-unlock-all', '1') } catch { /* ignore */ }
      setUnlockAll(true)
      setUnlockedLevels(LEVELS.map(() => true))
      setColUnlocked(LEVELS.map(lvl => lvl.lessons.map(() => true)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [introDone])

  // ── Reia tot jocul de la zero: șterge progresul salvat și readuce toate
  //   flag-urile la valorile inițiale (aceleași cu cele din useState de mai
  //   sus). Cerută printr-un buton + un modal de confirmare, ca să nu se
  //   piardă progresul dintr-o apăsare greșită. ──
  const resetGame = useCallback(() => {
    autoCancel.current = true
    currentAudio.current?.pause()
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
    // la re-start, cardurile „Un sunet nou” și notele beginner se văd din nou, ca prima dată
    try { localStorage.removeItem(SOUND_INTRO_SEEN_KEY); localStorage.removeItem(BEGINNER_NOTE_SEEN_KEY) } catch { /* ignore */ }
    setSeenIntros(new Set())
    setSeenBeginnerNotes(new Set())
    setIntroLesson(null)

    setLevelIndex(0)
    setUnlockedLevels(LEVELS.map((_, i) => i === 0))
    setColUnlocked(LEVELS.map((lvl, i) => lvl.lessons.map((_, ci) => i === 0 && ci === 0)))
    setStarsEarned(LEVELS.map(lvl => lvl.lessons.map(() => 0)))
    setActive(0)
    setAllDone(false)

    setPlayingWord(null)
    setPlayingColId(null)
    setIsPlayingRep(false)
    setPoppingStarIndex(null)
    setCelebrating(false)
    setFreePracticeCount(0)
    setLevelCelebrating(false)
    setShowLevelOverlay(false)
    setJustRevealedIndex(null)
    cancelMascotReward()
    setEmptyingColumnId(null)
    setShowResetConfirm(false)
  }, [cancelMascotReward])

  const stopPlayback = useCallback(() => {
    autoCancel.current = true
    currentAudio.current?.pause()
  }, [])

  // ── Click pe LITERA din capul coloanei: Aik propune „Let's play!" și se
  //    aude sunetul izolat (matchWord). Doar la CLICK, nu la hover.
  //    La prima activare a fiecărei coloane (earned === 0, după intro),
  //    același ritual rulează automat de 3 ori — Aik din colțul stânga-sus
  //    al coloanei active zvâcnește și „scoate” sunetul din gură. ──
  const letterSoundStopRef = useRef<(() => void) | null>(null)

  // ── Redă sunetul izolat al literei de `times` ori:
  //   • litera din cap zvâcnește (letterPulseId)
  //   • Aik din colțul coloanei active zvâcnește + undă de sunet din gură
  //   Folosit la startul fiecărei coloane (3×) și la click pe literă (1×).
  // Tabel de variante (sau „= đ") lângă simbolul din cap, vizibil câteva secunde după apăsare / ritual ×3
  const [eqShownId, setEqShownId] = useState<string | null>(null)
  const eqTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showSymbolEq = useCallback((id: string) => {
    const lesson = FLAT_LESSONS.find(x => x.id === id)
    if (!lesson || !headEqBox(lesson)) return
    setEqShownId(id)
    if (eqTimerRef.current) clearTimeout(eqTimerRef.current)
    eqTimerRef.current = setTimeout(() => setEqShownId(null), HEAD_EQ_VISIBLE_MS)
  }, [])
  useEffect(() => () => { if (eqTimerRef.current) clearTimeout(eqTimerRef.current) }, [])

  const playLetterPulse = useCallback(async (l: Lesson, times = 1) => {
    if (!introDone || isPlayingRep || playingWord !== null) return
    letterSoundStopRef.current?.()
    autoCancel.current = false
    const accent = resolveAccent(l.words[0], l)
    const word = l.matchWord ?? l.words[0].text
    for (let i = 0; i < times; i++) {
      if (autoCancel.current) break
      setLetterPulseId(l.id)
      setMegaphoneId(l.id)
      const megaMinOn = new Promise<void>(r => setTimeout(r, 1000))   // megafonul rămâne scos cel puțin 1 s (apare încet)
      showSymbolEq(l.id)
      if (i === 0 && times > 1) triggerFox(LETTER_FOX_PROMPT, 'greeting')
      const { promise, stop } = speakWord(word, { accent })
      letterSoundStopRef.current = stop
      // zvâcnirea literei + Aik ~420ms (sincron cu animația CSS)
      await Promise.race([
        promise,
        new Promise<void>(r => setTimeout(r, 420)),
      ])
      setLetterPulseId(cur => (cur === l.id ? null : cur))
      try { await promise } catch { /* ignore */ }
      await megaMinOn
      setMegaphoneId(cur => (cur === l.id ? null : cur))
      if (letterSoundStopRef.current === stop) letterSoundStopRef.current = null
      if (autoCancel.current) break
      if (i < times - 1) {
        // interval mai mare la startul coloanei (×3); click pe literă (×1) nu ajunge aici
        await new Promise(r => setTimeout(r, LETTER_PULSE_GAP_MS))
      }
    }
    setMegaphoneId(cur => (cur === l.id ? null : cur))   // și la oprire bruscă (autoCancel): megafonul se retrage
  }, [introDone, isPlayingRep, playingWord, triggerFox, showSymbolEq])

  const handleLetterClick = useCallback((l: Lesson, i: number, itemLevelIdx = levelIndex) => {
    if (!introDone || isPlayingRep || playingWord !== null) return
    if (!colUnlocked[itemLevelIdx]?.[i]) return
    if (!seenIntros.has(l.id)) return
    void playLetterPulse(l, 1)
  }, [introDone, isPlayingRep, playingWord, colUnlocked, levelIndex, seenIntros, playLetterPulse])
  useEffect(() => () => { letterSoundStopRef.current?.() }, [])

  // Mânuța + pulsul dispar când coloana rulează (apăsat START sau pornit singur),
  // când s-a câștigat deja o stea sau când se schimbă coloana.
  useEffect(() => {
    if (!startHintOn) return
    if (isPlayingRep || earned > 0 || lesson?.id !== 'a') setStartHintOn(false)
  }, [startHintOn, isPlayingRep, earned, lesson])

  // Mânuța pe START (lecția „a", nicio stea): apare în repaus, ca îndemn — coloana nu pornește singură.
  useEffect(() => {
    if (!hydrated || !introHydrated || !introDone || introLesson || isPlayingRep || ritualRunning || buleleVulpiiConfig) return
    if (lesson?.id === 'a' && earned === 0) setStartHintOn(true)
  }, [hydrated, introHydrated, introDone, introLesson, isPlayingRep, ritualRunning, buleleVulpiiConfig, lesson, earned])

  // ── Apasă pe UN cuvânt anume din listă → se aude doar el, o singură dată,
  //    fără să pornească repetiția întregii coloane și fără să afecteze
  //    stelele/progresul. Blocat cât timp o repetiție de coloană e deja în
  //    desfășurare, ca să nu se suprapună două voci. La al treilea click pe
  //    același cuvânt, acesta ajunge în „Cuvinte de exersat". ──
  const playSingleWord = useCallback((word: string, colId: string, isUnlocked: boolean, accent: Accent = 'en-US') => {
    if (isPlayingRep || playingWord !== null || !isUnlocked) return
    autoCancel.current = false
    void playWord(word, colId, accent)

    setWordClickCounts(prev => {
      const key = `${colId}:${word}`
      const count = (prev[key] ?? 0) + 1
      if (count === REVIEW_THRESHOLD) {
        setReviewWords(rw => rw.some(r => r.word === word && r.colId === colId) ? rw : [...rw, { word, colId, accent }])
        triggerFox(`„${word}" pare dificil — l-am pus la exersat!`, 'hint')
      }
      return { ...prev, [key]: count }
    })
  }, [isPlayingRep, playingWord, playWord, triggerFox])

  // ── Quick feedback: redă DOAR elementul apăsat (cuvânt sau simbol), din orice coloană.
  //    Fără progres, fără contor „de exersat", fără selectarea coloanei. O apăsare nouă
  //    o înlocuiește pe cea în curs (secvența `quickSeq` împiedică stările să se calce). ──
  const quickSeq = useRef(0)
  const quickPlayWord = useCallback(async (word: string, colId: string, accent: Accent = 'en-US') => {
    const my = ++quickSeq.current
    letterSoundStopRef.current?.()
    currentAudio.current?.pause()
    autoCancel.current = false
    setLetterPulseId(null)
    setPlayingWord(word)
    setPlayingColId(colId)
    try {
      const { promise, stop } = speakWord(word, { accent })
      currentAudio.current = { pause: stop }
      await promise
      if (currentAudio.current?.pause === stop) currentAudio.current = null
    } catch { /* ignore */ }
    if (quickSeq.current === my) { setPlayingWord(null); setPlayingColId(null) }
  }, [])

  const quickPlayLetter = useCallback(async (l: Lesson) => {
    const my = ++quickSeq.current
    letterSoundStopRef.current?.()
    currentAudio.current?.pause()
    autoCancel.current = false
    setPlayingWord(null)
    setPlayingColId(null)
    setLetterPulseId(l.id)
    showSymbolEq(l.id)   // feedback: aceeași casetă de variante ca la REPEAT
    try {
      const { promise, stop } = speakWord(l.matchWord ?? l.words[0].text, { accent: resolveAccent(l.words[0], l) })
      letterSoundStopRef.current = stop
      await promise
      if (letterSoundStopRef.current === stop) letterSoundStopRef.current = null
    } catch { /* ignore */ }
    if (quickSeq.current === my) setLetterPulseId(cur => (cur === l.id ? null : cur))
  }, [showSymbolEq])

  // Feedback „pur”: doar sunet (+ variante). Nu atinge antrenamentul — în timpul unei repetări/ritual apăsările sunt ignorate.
  const fbLetter = (l: Lesson) => { if (isPlayingRep || ritualRunning) return; void quickPlayLetter(l) }
  const fbWord = (w: string, colId: string, accent: Accent) => { if (isPlayingRep || ritualRunning) return; void quickPlayWord(w, colId, accent) }
  const onBarSymbol = (e: ReactMouseEvent<HTMLElement>, l: Lesson) => {
    const r = e.currentTarget.getBoundingClientRect()
    const w = symbolWrapRef.current?.getBoundingClientRect()
    setBarEq({ id: l.id, left: r.left - (w?.left ?? 0) + r.width / 2 })
    fbLetter(l)
  }

  const toggleQuickFeedback = useCallback(() => {
    if (!quickFeedback) {
      // intrare: oprește orice repetare/redare și blochează pornirea automată a coloanei active
      if (isPlayingRep) replayStopRef.current = true
      pendingAutoReplayRef.current = false
      autoCancel.current = true
      currentAudio.current?.pause()
      letterSoundStopRef.current?.()
      cancelMascotReward()
      setPausedColKey(`${levelIndex}:${active}`)
      setQuickFeedback(true)
    } else {
      quickSeq.current++
      currentAudio.current?.pause()
      letterSoundStopRef.current?.()
      setPlayingWord(null)
      setPlayingColId(null)
      setLetterPulseId(null)
      setQuickFeedback(false)
    }
  }, [quickFeedback, isPlayingRep, levelIndex, active, cancelMascotReward])

  // ── Repetări în lanț — doar după START. Elevul apasă START (Aik își spune sunetele, apoi rulează coloana);
  //   la sfârșitul unei repetări steaua se acordă (handleMainButton) → `earned` crește → efectul pornește
  //   următoarea repetare, până la REPS_PER_LESSON. STOP (pausedColKey), jocul, overlay-ul de nivel sau
  //   schimbarea coloanei întrerup lanțul; o coloană nouă nu pornește niciodată singură. ──
  useEffect(() => {
    if (!hydrated || !introHydrated || !beginnerNoteHydrated || !introDone) return
    if (introLesson || isPlayingRep || ritualRunning || buleleVulpiiConfig || showLevelOverlay || showResetConfirm || quickFeedback) return
    if (letterPulseId) return
    if (startedColKey !== `${levelIndex}:${active}`) return   // nepornită de elev
    if (pausedColKey === `${levelIndex}:${active}`) return   // oprită cu STOP sau întreruptă cu click
    if (!colUnlocked[levelIndex]?.[active] || earned === 0 || earned >= REPS_PER_LESSON) return
    const t = setTimeout(() => { void handleMainButton() }, REP_GAP_MS)
    return () => clearTimeout(t)
  }, [hydrated, introHydrated, beginnerNoteHydrated, introDone, introLesson, isPlayingRep, ritualRunning, buleleVulpiiConfig,
      showLevelOverlay, showResetConfirm, colUnlocked, levelIndex, active, earned, handleMainButton,
      letterPulseId, pausedColKey, startedColKey, quickFeedback])

  // ── Telefon: o singură coloană pe rând (vezi @media max-width:720px din
  //   globals.css), deci coloana activă poate fi în afara ecranului. La
  //   schimbarea ei (avans automat, atingere, reluare după salvare) o centrăm
  //   pe verticala ecranului. Două treceri: a doua, după ce layout-ul se așază
  //   (coloana activă se extinde cu stele/buton, animația de reveal). Dacă
  //   coloana e mai înaltă decât ecranul, îi aliniem capul sus. Desktop: nu face nimic. ──
  useEffect(() => {
    if (!hydrated) return
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 720px)').matches) return
    const centerActive = () => {
      const el = colRefs.current[level.lessons[active]?.id]
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.visualViewport?.height ?? window.innerHeight
      const top = r.height >= vh - 24 ? 12 : (vh - r.height) / 2
      window.scrollTo({ top: Math.max(0, window.scrollY + r.top - top), behavior: 'smooth' })
    }
    const t1 = setTimeout(centerActive, 150)
    const t2 = setTimeout(centerActive, 800)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [hydrated, active, level])

  // ── Mesajul implicit al vulpii — calculat live din starea lecției, nu
  //   ales dintr-o listă fixă de „tips" (vezi FoxHelper.tsx). ──
  const foxIdleHint = useMemo(() => {
    if (allDone) return 'Ai terminat tot parcursul — felicitări! 🎉'
    if (hasTrophy) return 'Coloana asta e gata — treci la următoarea!'
    if (earned === 0) return 'Ascultă coloana și repetă fiecare cuvânt cu voce tare.'
    return `Mai ai nevoie de ${REPS_PER_LESSON - earned} stele ca să deblochezi următoarea coloană.`
  }, [allDone, hasTrophy, earned])

  const renderHeadEq = (l: Lesson) => {
    if (eqShownId !== l.id || !headEqBox(l)) return null
    const box = headEqBox(l)!
    const sv = symbolView(l)
    // culoarea/stilul simbolului din cap: negru la consoane, alb cu chenar negru la ə+
    const ink: CSSProperties = sv.whiteOutlined
      ? { ...WHITE_OUTLINED_TEXT_STYLE, borderColor: '#111' }
      : { color: sv.color === CONSONANT_BLACK ? '#111' : sv.color }
    let step = 0
    return (
      <span
        className={`lesson-letter-variants${box.dia.length ? ' has-dia' : ''}${quickFeedback ? ' is-qf-box' : ''}`}
        style={{ '--dia-n': box.dia.length } as CSSProperties}
        ref={(el) => flipVariantsIfOffscreen(el)}
        aria-hidden="true"
      >
        <span className="lesson-letter-variants-eq" style={lessonSymbolTextStyle(l, true)}>=</span>
        {box.dia.map(g => (
          <span
            key={'d' + g}
            className="lesson-letter-variant lesson-letter-variant-square lesson-letter-variant-dia"
            style={{ ...ink, animationDelay: `${step++ * 60}ms` }}
          >
            {DIA_MARKS.has(g) ? <span className="dia-mark">{g}</span> : ringify(g)}
          </span>
        ))}
        {box.vars.map(g => (
          <span
            key={'v' + g}
            className={`lesson-letter-variant${box.squareVars ? ' lesson-letter-variant-square' : ''}`}
            style={{ ...ink, animationDelay: `${step++ * 60}ms` }}
          >
            {ringify(g)}
          </span>
        ))}
      </span>
    )
  }

  return (
    <main className="lesson-page">
      <div className="lesson-top-row">
        <div className="lesson-top-links">
          {/* EiC: înlocuiește „← Pagina principală". Blocat până se termină toate lecțiile;
              deblocat → masa EiC (/masa), fără ocol prin pagina principală. */}
          {allDone || unlockAll ? (
            <Link href="/masa" className="lesson-back-btn" onClick={stopPlayback}>EiC</Link>
          ) : (
            <button type="button" className="lesson-back-btn" disabled aria-disabled="true"
              title="Se deblochează după ce termini toate lecțiile"
              style={{ opacity: .55, cursor: 'not-allowed' }}>
              🔒 EiC
            </button>
          )}
          <button type="button" className="lesson-reset-btn" onClick={() => setShowResetConfirm(true)}>
            Re-start
          </button>
          <div className="eic2-menu" style={{ marginBottom: 0 }} ref={gamesMenuRef}>
            <button type="button" onClick={() => setShowGamesMenu(v => !v)}
              aria-expanded={showGamesMenu} aria-haspopup="menu"
              style={{ background: '#fff7e6', color: '#5a4620', border: '1px solid #efcf87', borderRadius: 999, padding: '5px 11px', fontWeight: 900, fontSize: 12, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 2px 7px #8a682019', cursor: 'pointer', fontFamily: 'inherit' }}>
              🦊 Jocuri ▾
            </button>
            {showGamesMenu && (
              <div className="eic2-menu-list" role="menu">
                <Link href="/eic2" role="menuitem" className="eic2-menu-item"
                  onClick={() => { setShowGamesMenu(false); stopPlayback() }}>
                  🏓 Joacă EiC2 (recapitulare)
                </Link>
              </div>
            )}
          </div>
          <button type="button"
            aria-pressed={easyMode}
            onClick={() => { const next = !easyMode; setEasyMode(next); try { localStorage.setItem('eic-easy-mode', next ? '1' : '0') } catch { /* ignore */ } }}
            style={{ background: easyMode ? '#5a4620' : '#fff7e6', color: easyMode ? '#fff7e6' : '#5a4620', border: '1px solid #efcf87', borderRadius: 999, padding: '5px 11px', fontWeight: 900, fontSize: 12, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 2px 7px #8a682019', cursor: 'pointer', fontFamily: 'inherit' }}>
            Easy
          </button>
          <button type="button"
            aria-pressed={showRepeatLessons}
            onClick={() => { if (!showRepeatLessons) { rlFirstRef.current = true; setRepeatGroup(groupFinished(selectedSymbolGroup) ? selectedSymbolGroup : (finishedGroups[0] ?? 0)); if (quickFeedback) toggleQuickFeedback() } setShowRepeatLessons(v => !v) }}
            style={{ background: showRepeatLessons ? '#5a4620' : '#fff7e6', color: showRepeatLessons ? '#fff7e6' : '#5a4620', border: '1px solid #efcf87', borderRadius: 999, padding: '5px 11px', fontWeight: 900, fontSize: 12, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 2px 7px #8a682019', cursor: 'pointer', fontFamily: 'inherit' }}>
            Repeat Lessons
          </button>
          <p className="lesson-subhead lesson-top-hint">
            {allDone ? 'Repetă cuvintele cu voce tare' : 'Ascultă coloana de 3 ori și repetă fiecare cuvânt cu voce tare'}
          </p>
        </div>
      </div>

      {/* ── Linia permanentă cu TOATE simbolurile (deblocate + blocate).
          Grupate vizual câte 4 (gap mai mare la fiecare 4). Derulare
          orizontală dacă nu încap. Selectarea unui simbol deblocat
          afișează exclusiv coloana lui și pornește antrenamentul. ── */}
      <div ref={symbolWrapRef} className="symbol-bar-wrap" role="toolbar" aria-label="Selectare grupuri de simboluri">
        <button
          type="button"
          className="symbol-bar-arrow"
          aria-label="Grupul anterior"
          disabled={!canGoPrevGroup}
          onClick={() => goSymbolGroup(-1)}
        >
          ‹
        </button>
        <div ref={symbolBarRef} className="symbol-bar">
          {/* Butonașe care DOAR redau sunetul (și arată variantele), apropiate în grupe de câte 4.
              Lecțiile terminate nu mai apar aici: sunt în „Repeat Lessons”. */}
          {Array.from({ length: Math.ceil(ALL_SYMBOLS.length / 4) }, (_, groupIndex) => {
            if (!groupVisibleInBar(groupIndex)) return null
            const items = ALL_SYMBOLS.slice(groupIndex * 4, groupIndex * 4 + 4)
            return (
              <div
                key={groupIndex}
                data-symbol-group={groupIndex}
                className={`sb-group${selectedSymbolGroup === groupIndex ? ' is-selected' : ''}`}
                role="group"
                aria-label={`Lesson ${groupIndex + 1}`}
              >
                {items.map(item => {
                  const unlocked = !!colUnlocked[item.levelIdx]?.[item.colIdx]
                  const sv = symbolView(item.lesson)
                  const isCur = item.levelIdx === levelIndex && item.colIdx === active
                  return (
                    <button
                      key={item.lesson.id}
                      type="button"
                      className={`sb-btn${isCur ? ' is-current' : ''}${unlocked ? '' : ' is-locked'}`}
                      aria-label={`Ascultă sunetul ${sv.text}`}
                      onClick={(e) => onBarSymbol(e, item.lesson)}
                    >
                      <span className="lesson-letter" style={lessonSymbolTextStyle(item.lesson, true)}>
                        {ringify(HEAD_SYMBOL_ALIAS[item.lesson.id]?.show ?? sv.text)}
                      </span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className="symbol-bar-arrow"
          aria-label="Grupul următor"
          disabled={!canGoNextGroup}
          onClick={() => goSymbolGroup(1)}
        >
          ›
        </button>
        {barEq && eqShownId === barEq.id && (() => {
          const bl = FLAT_LESSONS.find(x => x.id === barEq.id)
          const box = bl ? headEqBox(bl) : null
          if (!bl || !box) return null
          const sv = symbolView(bl)
          const ink: CSSProperties = sv.whiteOutlined
            ? { ...WHITE_OUTLINED_TEXT_STYLE, borderColor: '#111' }
            : { color: sv.color === CONSONANT_BLACK ? '#111' : sv.color }
          return (
            <div className="sb-eq" style={{ left: `clamp(80px, ${barEq.left}px, calc(100% - 80px))` }} aria-hidden="true">
              <span className="sb-eq-sign" style={lessonSymbolTextStyle(bl, true)}>=</span>
              {box.dia.map(g => (
                <span key={'d' + g} className="sb-eq-v" style={ink}>{DIA_MARKS.has(g) ? <span className="dia-mark">{g}</span> : ringify(g)}</span>
              ))}
              {box.vars.map(g => (
                <span key={'v' + g} className="sb-eq-v" style={ink}>{ringify(g)}</span>
              ))}
            </div>
          )
        })()}
      </div>

      <div className="lesson-layout" {...swipeProps}>
      <div className="lesson-grid">
        {gridItems.map(({ item, g, groupStart }) => {
          const l = item.lesson
          const i = item.colIdx
          const itemLevelIdx = item.levelIdx
          const isUnlocked   = !!colUnlocked[itemLevelIdx]?.[i]
          const isActive     = levelIndex === itemLevelIdx && active === i
          const stars        = starsEarned[itemLevelIdx]?.[i] ?? 0
          const trophyEarned = stars >= REPS_PER_LESSON
          const isNextUp     = itemLevelIdx === levelIndex && i === nextUpIndex
          const isRevealing  = itemLevelIdx === levelIndex && justRevealedIndex === i
          const colBands     = bandsFor(l.id)
          const isTricolor   = !!colBands
          const triBg        = colBands ? bandsCssHorizontal(colBands) : l.color
          const style = { '--lesson-color': l.color } as CSSProperties
          // coloană inactivă și nepărcursă: doar efect de feedback (sunet + variante), fără selectare/antrenament
          const fbOnly = quickFeedback || (!isActive && !isUnlocked)   // coloana deblocată dar neterminată (abandonată) se poate alege: pornește de la START
          return (
            <Fragment key={l.id}>
            {groupStart && (
              <h2
                data-col-group={g}
                className={`lesson-group-title${g === selectedSymbolGroup ? ' is-selected' : ' is-offgroup'}`}
              >
                Lesson {g + 1}
              </h2>
            )}
            <div
              ref={(el) => { colRefs.current[l.id] = el }}
              data-col-group={g}
              className={`lesson-col${g !== selectedSymbolGroup ? ' col-offgroup' : ''}${groupStart ? ' col-group-start' : ''} ${isUnlocked ? 'is-unlocked' : 'is-locked'} ${fbOnly ? 'is-qf' : ''} ${isActive && isUnlocked ? 'is-active' : ''} ${isNextUp ? 'is-next-up' : ''} ${isRevealing ? 'is-revealing' : ''}`}
              style={style}
              onClick={fbOnly ? undefined : () => selectSymbol(itemLevelIdx, i)}
              onMouseEnter={() => { if (!fbOnly && itemLevelIdx === levelIndex) hoverSelectColumn(i) }}
              onMouseLeave={cancelHoverSelectColumn}
            >
              <div className="lesson-col-head" onClick={() => { if (fbOnly) fbLetter(l); else handleLetterClick(l, i, itemLevelIdx) }}>
                {!isUnlocked && <span className="lesson-lock" aria-label="blocat">{isNextUp ? '🔓' : '🔒'}</span>}
                <span className="lesson-number" aria-hidden="true">{GLOBAL_LESSON_NUMBER[l.id]}</span>

                {/* Litera iese din gura lui Aik, într-un balon comics
                    (contur gros + coadă spre gură). Pe coloana activă Aik e
                    vizibil; pe celelalte deblocate rămâne doar balonul. */}
                <div
                  className={[
                    'aik-speech',
                    isUnlocked ? 'is-unlocked' : 'is-locked',
                    isActive && isUnlocked ? 'is-active' : '',
                    letterPulseId === l.id ? 'is-speaking' : '',
                    megaphoneId === l.id ? 'is-heard' : '',   // sunetul simbolului se aude: apare colțișorul balonului (și megafonul)
                  ].filter(Boolean).join(' ')}
                >
                  {isActive && isUnlocked && (
                    <>
                      {/* Medalionul de sus = capul lui Aik. Deasupra lui stă tăblița de lemn „HELP",
                          care deschide meniul vulpii; mesajele lui Aik apar mai sus, deasupra tăbliței. */}
                      <div className="aik-corner">
                        <div className="aik-corner-face" aria-hidden="true">
                          <FoxReel
                            frames={letterPulseId === l.id ? FACE_SPEAK_REEL : FACE_IDLE_REEL}
                            className="aik-corner-head"
                          />
                          {/* Megafonul iese încet din colțul chenarului când se aude sunetul simbolului, apoi se retrage */}
                          <svg
                            className={`aik-megaphone${megaphoneId === l.id ? ' is-on' : ''}`}
                            viewBox="0 0 46 32"
                            aria-hidden="true"
                          >
                            <path className="mega-wave" d="M35 10 q4 6 0 12" fill="none" stroke="#1a1917" strokeWidth="2.4" strokeLinecap="round" />
                            <path className="mega-wave" d="M39 6 q7 10 0 20" fill="none" stroke="#1a1917" strokeWidth="2.4" strokeLinecap="round" />
                            <path d="M10 22 l2.6 7 a1.8 1.8 0 0 0 1.7 1.2 h2 a1.4 1.4 0 0 0 1.3-1.9 l-2-6.3z" fill="#fff" stroke="#1a1917" strokeWidth="2" strokeLinejoin="round" />
                            <path d="M5 11 h6 l16-8 a2 2 0 0 1 3 1.8 v22.4 a2 2 0 0 1-3 1.8 l-16-8 h-6 a3 3 0 0 1-3-3 v-6 a3 3 0 0 1 3-3z" fill="var(--lesson-color, #EE5B00)" stroke="#1a1917" strokeWidth="2" strokeLinejoin="round" />
                            <ellipse cx="29.5" cy="16" rx="1.8" ry="9" fill="#fff" opacity=".55" />
                          </svg>
                        </div>
                        <div className="aik-help" onClick={(e) => e.stopPropagation()}>
                          <HelpSign
                            className="help-sign"
                            width={50}
                            ropes={false}
                            cream
                            ariaLabel="HELP: meniul lui Aik"
                            expanded={helpMenuOpen}
                            onClick={() => setHelpMenuOpen(o => !o)}
                            style={{ position: 'relative', display: 'block' }}
                          />
                          {helpMenuOpen && (
                            <div className="fox-menu aik-help-menu" role="menu">
                              {[
                                { id: 'what-now', label: 'Ce să fac acum?', onClick: () => triggerFox(foxIdleHint, 'hint') },
                                { id: 'repeat', label: 'Repetă sunetul', onClick: () => { if (!isPlayingRep) handleMainButton() } },
                                { id: 'help', label: 'Am nevoie de ajutor', onClick: () => triggerFox('Apasă pe orice cuvânt ca să-l auzi separat, sau „PLAY" (apare după prima repetare) ca să treci la joc și apoi la coloana următoare.', 'hint') },
                              ].map(a => (
                                <button
                                  key={a.id}
                                  type="button"
                                  role="menuitem"
                                  className="fox-menu-item"
                                  onClick={() => { a.onClick(); setHelpMenuOpen(false) }}
                                >
                                  {a.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      {!showLevelOverlay && introDone && !helpMenuOpen && (
                        <FoxTips queue={foxQueue} onDequeue={dequeueFox} />
                      )}
                    </>
                  )}
                  <div className="aik-speech-bubble">
                    <span className="aik-speech-tail" aria-hidden="true" />
                    <div
                      className={`lesson-letter${letterPulseId === l.id ? ' is-pulsing' : ''}`}
                      // Tricolor pe /ou/ când e deblocată; altfel culoarea coloanei.
                      // Conturul comics e pe .aik-speech-bubble, nu pe literă.
                      // Și pe coloana blocată simbolul apare în culoarea lui (și se vede zvâcnirea la FEEDBACK).
                      style={lessonSymbolTextStyle(l, true)}
                    >
                      <span className={letterPulseId === l.id ? 'letter-inflate' : undefined}>
                        {ringify(HEAD_SYMBOL_ALIAS[l.id]?.show ?? symbolView(l).text)}
                      </span>
                    </div>
                    {renderHeadEq(l)}
                  </div>
                </div>
              </div>

              {isUnlocked && (
                <div ref={(el) => { cupRefs.current[l.id] = el }} className="lesson-cup-wrap">
                  <Cup
                    progressPct={(stars / REPS_PER_LESSON) * 100}
                    size={42}
                    color={l.color}
                    bandColors={colBands ?? undefined}
                    celebrating={isActive && celebrating}
                    allFull={trophyEarned}
                    idSuffix={l.id}
                    showBubbles
                    activePulse={isActive && !trophyEarned}
                    emptying={emptyingColumnId === l.id}
                  />
                </div>
              )}
              {!isUnlocked && isNextUp && (
                <p className="lesson-next-hint">se deschide imediat</p>
              )}

              {isActive && isUnlocked && !buleleVulpiiConfig && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', width: '100%', margin: '6px 0' }}>
                  <button
                    type="button"
                    className={`lesson-replay-btn${isPlayingRep || ritualRunning ? ' is-running' : ''}${isTricolor ? ' is-tricolor' : ''}${startHintOn && l.id === 'a' && stars === 0 && !isPlayingRep ? ' is-hinting' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setStartHintOn(false)
                      const colKey = `${levelIndex}:${active}`
                      if (ritualRunning) {   // STOP în timpul ritualului Aik
                        autoCancel.current = true
                        letterSoundStopRef.current?.()
                        setPausedColKey(colKey)
                        return
                      }
                      if (isPlayingRep) { handleReplayStop(); return }
                      setPausedColKey(null)
                      if (fbOnly) setQuickFeedback(false)   // START = regim de repetare, nu de feedback
                      if (trophyEarned) { void handleReplay(); return }
                      setStartedColKey(colKey)
                      void (async () => {
                        // prima rulare a coloanei: Aik își spune întâi sunetele (×3), apoi rulează coloana
                        if (stars === 0 && lesson) {
                          setRitualRunning(true)
                          letterPulseDoneRef.current.add(lesson.id)
                          await playLetterPulse(lesson, 3)
                          setRitualRunning(false)
                          if (autoCancel.current) return
                        }
                        await handleMainButton()   // coloană neterminată: pornește antrenamentul
                      })()
                    }}
                    aria-label={isPlayingRep || ritualRunning ? 'Stop: oprește repetarea' : 'Go on: continuă coloana'}
                    style={{
                      '--rp-bg': triBg,
                      '--rp-pct': `${isPlayingRep ? replayProgress : 0}%`,
                    } as CSSProperties}
                  >
                    <span className="lesson-replay-fill" aria-hidden="true" />
                    <span className="lesson-replay-label">{isPlayingRep || ritualRunning ? <><span aria-hidden="true">■</span> STOP</> : stars === 0 ? <><span aria-hidden="true" className="start-arrow-hint"><PlayTri /></span> START</> : repeatLabel}</span>
                    <span className="lesson-replay-label lesson-replay-label-on" aria-hidden="true">{isPlayingRep || ritualRunning ? <><span aria-hidden="true">■</span> STOP</> : stars === 0 ? <><span aria-hidden="true" className="start-arrow-hint"><PlayTri /></span> START</> : repeatLabel}</span>
                  </button>
                </div>
              )}
              {!(isActive && isUnlocked && trophyEarned && !buleleVulpiiConfig) && (
              <div className="lesson-stars" aria-label={`${stars} din ${REPS_PER_LESSON} stele`}>
                {Array.from({ length: REPS_PER_LESSON }).map((_, s) => (
                  <span
                    key={s}
                    ref={(el) => { starRefs.current[`${l.id}-${s}`] = el }}
                    className={`lesson-star-slot ${s < stars ? 'is-filled' : ''}`}
                  >
                    <StarIcon className="lesson-star-icon" />
                    {isActive && poppingStarIndex === s && (
                      <span className="lesson-star-pop" aria-hidden="true">
                        <span className="pop-cup">🏆</span>
                        <StarIcon className="pop-star" />
                        <Confetti count={7} />
                      </span>
                    )}
                  </span>
                ))}
              </div>
              )}

              <div className="lesson-words">
                {l.words.map((w: LessonWord) => {
                  const isPlaying = playingWord === w.text && playingColId === l.id
                  const canClick  = fbOnly || (isUnlocked && !isPlayingRep && playingWord === null)
                  return (
                    <button
                      key={w.text}
                      type="button"
                      className={`lesson-word ${isPlaying ? 'is-playing' : ''} ${canClick ? 'is-clickable' : ''}`}
                      onClick={(e) => { e.stopPropagation(); if (fbOnly) fbWord(w.text, l.id, resolveAccent(w, l)); else playSingleWord(w.text, l.id, isUnlocked, resolveAccent(w, l)) }}
                      disabled={!canClick}
                      aria-label={`Ascultă cuvântul ${w.text}`}
                      title="Apasă ca să auzi doar acest cuvânt"
                    >
                      {/* cuvântul într-un strat propriu: la rulare doar el se animă (vezi .lesson-word-text), nu și butonul */}
                      <span className="lesson-word-text">
                        {l.id === 'wa' && WA_STYLED_WORDS[w.text.toLowerCase()]
                          ? <StyledWaWord text={w.text} segs={WA_STYLED_WORDS[w.text.toLowerCase()]} isLocked={!isUnlocked && !fbOnly} isPlaying={isPlaying} />
                          : wordNodes[w.text.toLowerCase()]
                          ? <WordRenderer nodes={wordNodes[w.text.toLowerCase()]} wordStr={w.text} flatSimple={l.id === 'o'} blackD={l.id === 'd-hat'} zhDisplay={l.id === 'zh'} />
                          : <MarkedWord text={w.text} mark={w.mark} lessonId={l.id} isLocked={!isUnlocked && !fbOnly} isPlaying={isPlaying} />}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Coloană terminată: ▶ PLAY (duce la joc) + NEXT (coloana următoare).
                  Prima trecere (înainte de stele pline): un singur buton ▶ PLAY = „Știu deja acest sunet" →
                  joc → coloana următoare (înainte se numea NEXT →). */}
              {isActive && isUnlocked && !easyMode && !buleleVulpiiConfig && trophyEarned && (
                <div className="lesson-col-btn-wrap lesson-col-btn-split">
                  <button
                    type="button"
                    className="lesson-col-btn"
                    onClick={(e) => { e.stopPropagation(); handleReplayPlay() }}
                    style={{ background: triBg }}
                  >
                    <span aria-hidden="true"><PlayTri /></span> PLAY
                  </button>
                  <button
                    type="button"
                    className="lesson-col-btn"
                    disabled={!nextColumnTarget()}
                    onClick={(e) => { e.stopPropagation(); handleNextColumn() }}
                    style={{ background: nextColumnTarget() ? LEVELS[nextColumnTarget()!.li].lessons[nextColumnTarget()!.ci].color : triBg }}
                  >
                    NEXT <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}
              {isActive && isUnlocked && !easyMode && !buleleVulpiiConfig && !trophyEarned && stars >= 1 && (
                <div className="lesson-col-btn-wrap">
                  <button
                    type="button"
                    className={`lesson-col-btn${l.id === 'a' && ((stars === 1 && isPlayingRep) || stars >= 2) ? ' is-nudging' : ''}`}
                    onClick={(e) => { e.stopPropagation(); handleStudiedButton() }}
                    style={{ background: triBg }}
                  >
                    <span aria-hidden="true" className={!isPlayingRep ? "go-on-arrow-hint" : undefined}><PlayTri /></span> PLAY
                  </button>
                </div>
              )}

            </div>
            </Fragment>
          )
        })}
      </div>
      {/* Titlul „Lesson N” e acum deasupra fiecărei lecții din grilă (telefon + calculator); h1-ul din sidebar ar fi dublură. */}
      </div>

      {/* ── Restul lecțiilor (cele care nu se lucrează acum), sub coloanele lecției afișate:
          câte patru coloane în formatul din v2 (antet cu simbol, stele, cuvinte colorate),
          mai mici, cu titlul „Lesson N". Lecțiile terminate (deblocate și trecute) merg jos, sub o linie cu titlul „Repeat". Apăsarea pe un grup deblocat îl afișează deasupra. ── */}
      {showRepeatLessons && (
      <div className="repeat-lessons-overlay" role="dialog" aria-modal="true" aria-label="Repeat Lessons">
      <div className="repeat-lessons-head">
      <div className="repeat-lessons-bar">
        <h2 className="repeat-lessons-title">Repeat Lessons</h2>
        <button type="button" className="repeat-lessons-close" onClick={() => setShowRepeatLessons(false)}>Exit</button>
      </div>
      {/* Bara de navigare a panoului: simboluri grupate câte 4, fără feedback; apăsarea pe un grup duce la lecția lui */}
      {finishedGroups.length > 0 && (
      <div className="rl-nav" role="toolbar" aria-label="Navigare lecții">
        <button type="button" className="rl-arrow" aria-label="Lecția anterioară" disabled={finishedGroups.indexOf(repeatGroup) <= 0} onClick={() => goRepeatGroup(-1)}>‹</button>
        <div ref={rlBarRef} className="rl-bar">
          {finishedGroups.map((g) => {
            const items = ALL_SYMBOLS.slice(g * 4, g * 4 + 4)
            return (
              <button
                key={g}
                data-rl-group={g}
                type="button"
                className={`rl-group-btn${repeatGroup === g ? ' is-selected' : ''}`}
                aria-pressed={repeatGroup === g}
                aria-label={`Lesson ${g + 1}: ${items.map(item => symbolView(item.lesson).text).join(', ')}`}
                onClick={() => setRepeatGroup(g)}
              >
                {items.map(item => {
                  const unlocked = !!colUnlocked[item.levelIdx]?.[item.colIdx]
                  const sv = symbolView(item.lesson)
                  return (
                    <span className={`symbol-group-symbol${unlocked ? '' : ' is-locked'}`} key={item.lesson.id}>
                      {!unlocked && <span className="symbol-group-lock" aria-hidden="true">🔒</span>}
                      <span className="lesson-letter" style={lessonSymbolTextStyle(item.lesson, true)}>
                        {ringify(HEAD_SYMBOL_ALIAS[item.lesson.id]?.show ?? sv.text)}
                      </span>
                    </span>
                  )
                })}
              </button>
            )
          })}
        </div>
        <button type="button" className="rl-arrow" aria-label="Lecția următoare" disabled={finishedGroups.indexOf(repeatGroup) >= finishedGroups.length - 1} onClick={() => goRepeatGroup(1)}>›</button>
      </div>
      )}
      </div>
      <section className="lesson-index" aria-label="Toate lecțiile">
        {(() => {
          const groupCount = Math.ceil(ALL_SYMBOLS.length / 4)
          const isFinished = (g: number) =>
            ALL_SYMBOLS.slice(g * 4, g * 4 + 4).every(it => (starsEarned[it.levelIdx]?.[it.colIdx] ?? 0) >= REPS_PER_LESSON)
          const renderGroup = (groupIndex: number) => {
          const items = ALL_SYMBOLS.slice(groupIndex * 4, groupIndex * 4 + 4)
          const groupUnlocked = items.some(item => !!colUnlocked[item.levelIdx]?.[item.colIdx])
          return (
            <div className="lesson-index-group" id={`rl-group-${groupIndex}`} key={groupIndex}>
              <h2 className="lesson-index-title">Lesson {groupIndex + 1}</h2>
              <div
                className={`lesson-index-row${groupUnlocked ? '' : ' is-locked'}${quickFeedback ? ' is-qf' : ''}`}
                role="button"
                tabIndex={groupUnlocked ? 0 : -1}
                aria-disabled={!groupUnlocked}
                aria-label={`Lesson ${groupIndex + 1}: ${items.map(item => symbolView(item.lesson).text).join(', ')}`}
                onClick={() => { if (!quickFeedback) { selectSymbolGroup(groupIndex); setShowRepeatLessons(false) } }}
                onKeyDown={(e) => { if (!quickFeedback && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectSymbolGroup(groupIndex); setShowRepeatLessons(false) } }}
              >
                {items.map(item => {
                  const l = item.lesson
                  const unlocked = !!colUnlocked[item.levelIdx]?.[item.colIdx]
                  const stars = starsEarned[item.levelIdx]?.[item.colIdx] ?? 0
                  return (
                    // Celulă clicabilă pe fiecare coloană (coloana în sine are pointer-events:none): apăsarea ei alege EXACT
                    // coloana respectivă (nu prima din grup), ca s-o poți repeta direct. Pe o coloană blocată rămâne
                    // comportamentul rândului (grupul → prima coloană deblocată).
                    <div
                      key={l.id}
                      className="lesson-index-cell"
                      onClick={quickFeedback ? (e) => {
                        e.stopPropagation()
                        void quickPlayLetter(l)
                      } : unlocked ? (e) => {
                        e.stopPropagation()
                        setSelectedSymbolGroup(groupIndex)
                        selectSymbol(item.levelIdx, item.colIdx)
                        setShowRepeatLessons(false)   // panoul se închide, coloana aleasă apare sus
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      } : undefined}
                    >
                    <div
                      className="lesson-col is-unlocked lesson-col-preview"
                      style={{ '--lesson-color': l.color } as CSSProperties}
                    >
                      <div className="lesson-col-head">
                        {!unlocked && <span className="lesson-lock" aria-label="blocat">🔒</span>}
                        <span className="lesson-number" aria-hidden="true">{GLOBAL_LESSON_NUMBER[l.id]}</span>
                        <div className="aik-speech is-unlocked">
                          <div className="aik-speech-bubble">
                            <span className="aik-speech-tail" aria-hidden="true" />
                            <div className="lesson-letter" style={lessonSymbolTextStyle(l, true)}>
                              <span>{ringify(HEAD_SYMBOL_ALIAS[l.id]?.show ?? symbolView(l).text)}</span>
                            </div>
                            {renderHeadEq(l)}
                          </div>
                        </div>
                      </div>
                      <div className="lesson-stars" aria-hidden="true">
                        {Array.from({ length: REPS_PER_LESSON }).map((_, s) => (
                          <span key={s} className={`lesson-star-slot ${s < stars ? 'is-filled' : ''}`}>
                            <StarIcon className="lesson-star-icon" />
                          </span>
                        ))}
                      </div>
                      <div className="lesson-words">
                        {l.words.map((w: LessonWord) => (
                          <div
                            key={w.text}
                            className={`lesson-word${quickFeedback ? ' is-clickable' : ''}${playingWord === w.text && playingColId === l.id ? ' is-playing' : ''}`}
                            onClick={quickFeedback ? (e) => { e.stopPropagation(); void quickPlayWord(w.text, l.id, resolveAccent(w, l)) } : undefined}
                          >
                            {l.id === 'wa' && WA_STYLED_WORDS[w.text.toLowerCase()]
                              ? <StyledWaWord text={w.text} segs={WA_STYLED_WORDS[w.text.toLowerCase()]} isLocked={false} isPlaying={false} />
                              : wordNodes[w.text.toLowerCase()]
                              ? <WordRenderer nodes={wordNodes[w.text.toLowerCase()]} wordStr={w.text} flatSimple={l.id === 'o'} blackD={l.id === 'd-hat'} zhDisplay={l.id === 'zh'} />
                              : <MarkedWord text={w.text} mark={w.mark} lessonId={l.id} isLocked={false} isPlaying={false} />}
                          </div>
                        ))}
                      </div>
                    </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
          }
          const finished = Array.from({ length: groupCount }, (_, g) => g).filter(isFinished)   // aici vin lecțiile terminate de pe pagina de bază
          return (
            <div className="lesson-repeat">
              {finished.length === 0 && <p className="repeat-lessons-empty">Nicio lecție terminată încă. Lecțiile terminate apar aici ca să le poți repeta.</p>}
              {finished.map(renderGroup)}
            </div>
          )
        })()}
      </section>
      </div>
      )}


      {introLesson && introExample && (
        <div className="sound-intro-overlay" role="dialog" aria-modal="true" aria-label={`Cum sună ${introLesson.letter}`}>
          <OnboardingSoundIntro
            phoneme={oldNewText(introLesson)}
            words={
              introLesson.id === 'gh-ph-f'
                // f: laugh (gh) deasupra, alphabet (ph) dedesubt — randate cu motorul real; gh/ph aliniate sub simbol
                ? ['laugh', 'alphabet'].map(t => {
                    const w = introLesson.words.find(x => x.text === t) ?? introLesson.words[0]
                    return { text: w.text, mark: w.mark, nodes: wordNodes[w.text.toLowerCase()], accent: resolveAccent(w, introLesson) }
                  })
                : introLesson.id === 'y'
                  // oi: ținta e doar offglide-ul (y/i) — vocala o rămâne roz (culoarea lui „o"), neatinsă de pătrat
                  ? [{ text: introExample.text, mark: introExample.mark.slice(-1), markAfter: ({ y: 'ỷ', i: 'ỉ' } as Record<string, string>)[introExample.mark.slice(-1).toLowerCase()], leadColor: LEVELS.flatMap(l => l.lessons).find(x => x.id === 'o')?.color }]
                  : [{ text: introExample.text, mark: introExample.mark }]
            }
            matchWord={introLesson.matchWord}
            color={introLesson.color}
            bands={bandsFor(introLesson.id) ?? undefined}
            accent={resolveAccent(introExample, introLesson)}
            onComplete={handleIntroComplete}
          />
        </div>
      )}

      {showLevelOverlay && (
        <div className="level-overlay" role="dialog" aria-modal="true" aria-label="Lecție finalizată">
          <div className="level-overlay-card">
            <div className={`level-overlay-cupwrap${victoryPhase === 'list' ? ' is-listed' : ''}`}>
              <span className="level-overlay-rays" style={{ '--ray-color': '#FFB300' } as CSSProperties} aria-hidden="true" />
              <div ref={victoryCupRef} className="level-overlay-bigcup" style={cupLanded ? { visibility: 'hidden' } : undefined}>
                <Cup
                  progressPct={100}
                  size={132}
                  color="#FFB300"
                  celebrating={levelCelebrating}
                  allFull
                  idSuffix={`overlay-${level.id}`}
                  confettiCount={32}
                  big
                  showBubbles
                />
              </div>
              <Mascot state="cheering" size={64} className="level-overlay-mascot" />
              {cupLanded && (
                <div className="level-overlay-nextwrap">
                  <button
                    className="level-overlay-btn level-overlay-next"
                    onClick={handleMainButton}
                    aria-label={nextLevel ? `Spre Lecția ${levelIndex + 2}` : 'Spre masa de lucru'}
                    style={{ background: nextLevel ? nextLevel.lessons[0].color : '#FFB300' }}
                  >
                    {nextLevel ? 'Next →' : 'EiC →'}
                  </button>
                </div>
              )}
            </div>
            {/* Lista succeselor: câte o cupă + numărul nivelului, de sus în jos, apoi de la stânga la dreapta */}
            <div className={`level-overlay-list${victoryPhase === 'list' ? ' is-shown' : ''}`}>
              {LEVELS.map((lv, i) => ({ lv, i }))
                .filter(({ i }) => i === levelIndex || isLevelDone(i))
                .map(({ lv, i }) => (
                  <div className="level-overlay-trophy" key={lv.id}>
                    <span
                      ref={i === levelIndex ? slotCupRef : undefined}
                      className="level-overlay-cup-mini"
                      style={i === levelIndex && !cupLanded ? { visibility: 'hidden' } : undefined}
                      aria-hidden="true"
                    >🏆</span>
                    <span className="level-overlay-num" style={{ background: lv.lessons[0].color }} aria-label={`Lecția ${i + 1} terminată`}>{i + 1}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {buleleVulpiiConfig && (
        <BuleleVulpiiOverlay
          config={{ ...buleleVulpiiConfig, easy: easyMode }}
          onDone={() => {
            setBuleleVulpiiConfig(null)
            pendingAdvanceRef.current?.()
            pendingAdvanceRef.current = null
          }}
        />
      )}

      {showResetConfirm && (
        <div className="reset-overlay" role="dialog" aria-modal="true" aria-label="Confirmare resetare">
          <div className="reset-overlay-card">
            <p className="reset-overlay-title">Reiei jocul de la început?</p>
            <p className="reset-overlay-sub">Tot progresul — stelele și nivelurile deblocate — va fi șters definitiv.</p>
            <div className="reset-overlay-actions">
              <button type="button" className="reset-overlay-cancel" onClick={() => setShowResetConfirm(false)}>
                Anulează
              </button>
              <button type="button" className="reset-overlay-confirm" onClick={resetGame}>
                Da, reia de la început
              </button>
            </div>
          </div>
        </div>
      )}

      {/* vulpea de recompensă — overlay `position: fixed`, poziționat prin
          coordonate viewport calculate o singură dată (vezi handleMainButton);
          nu urmărește nimic continuu, doar merge la stea, o duce la cupă și,
          la coloană completă, cară/varsă cupa coloanei în cupa mare ── */}
      <MascotReward animation={mascotAnimation} size={96} />

      {/* Aik mare, la centru, la deschiderea paginii — „zboară" apoi
          spre medalionul de sus, din coloana activă (vezi MascotIntro.tsx) ── */}
      {!introDone && <MascotIntro onComplete={() => setIntroDone(true)} />}

    </main>
  )
}
