// lib/symbolDisplay.ts
// Doar AFIȘARE: cum arată simbolul unei lecții în bulă (/learn), pe butonul de răspuns
// și pe pește. NU modifică levels.ts (lesson.letter rămâne simbolul IPA intern) și
// nu atinge motorul. Aici se țin înlocuirile cerute de Dorel (2026-11-06).

import { bandsFor, type Bands } from './tricolorStyle'

export interface Lesson2Display { id: string; letter: string; color: string }

export interface SymbolView {
  text: string                       // ce se scrie
  color: string                      // culoarea de bază a simbolului
  tricolor?: boolean                 // ə‍w: tricolor (ca până acum la əʊ); wa: negru–galben–negru
  bands?: Bands                      // cele trei benzi când tricolor = true
  whiteOutlined?: boolean            // l̩/m̩: alb cu chenar negru
}

// Consoanele: toate negre (simbol de apăsat + pește + bulă). „schwa” (ə cu r: her, fur, bird) e și ea neagră și
// se comportă la fel: la nivelul 1 peștele poartă simbolul din prima clipă (corpul negru nu l-ar deosebi de celelalte).
export const CONSONANT_IDS = new Set([
  'sh', 'ch', 'dj', 'th', 'dh', 'syllabic-lm', 'dot-z', 'ring-gz', 'tilde-v', 'd-hat', 'c-hook', 'schwa', 'gh-ph-f', 'zh', 'w',
])
export const CONSONANT_BLACK = '#000000'

// Înlocuiri de text (cheie = lesson.id). Orice id lipsă → lesson.letter ca până acum.
const TEXT_BY_ID: Record<string, string> = {
  ae: '\u2091a',          // /æ/ → ₑa (e subscript + a normal)
  au: 'aw',
  u: 'u',
  ou: 'ə\u200Dw',          // schwa + U+200D (SYLLABIC_MARKER) + w — ca la əʊ
  y: 'ỷ',                  // oɪ → ỷ (dacă vrei „oỷ”, schimbă aici)
  // Simboluri de BAZĂ pe butoane / cap de coloană (nu diacriticele din cuvinte).
  // Variantele (ŝ, ṫ, ṡ, x̊…) apar doar în tabelul de la activarea simbolului și în motor.
  sh: 'sh',
  ch: 'ch',
  dj: 'ğ',                 // /dʒ/ — simbolul principal = ğ (g cu brevă), ca în cuvintele din coloană; j trece în casetă
  dh: 'dh',             // /ð/ — th sonor: simbolul coloanei e „dh”
  th: 'tɦ',             // /θ ð/ — același ɦ (h cu cârlig) ca în cuvintele din coloană (think → tɦ)
  'dot-z': 'ṡ',            // /z/: simbolul principal = ṡ (s cu punct deasupra), ca în cuvintele din coloană (is → iṡ); z trece în casetă
  'ring-gz': 'x\u030A',    // /gz/ → x̊ (x cu inel), la fel ca în cuvintele din coloană (exam → ex̊am); ringify() desenează inelul
  'tilde-v': 'ᵮ',         // f → /v/ (of): simbolul = ᵮ (f cu tildă), la fel ca în cuvintele din coloană (of → oᵮ); fără casetă „= ᵮ”
  'syllabic-lm': 'ə+',     // schwa cu plus
  'c-hook': 'ƈ',           // blocul de s (c → /s/): simbolul = prima literă din primul cuvânt, așa cum apare în coloană (cent → „ƈ”, c cu cârlig)
  w: 'ű',                  // /w/ (queen, quick): simbolul = ű (u cu dublu accent ascuțit), la fel ca în cuvintele din coloană; fără casetă „= ű”
  zh: 'š',                  // /ʒ/ — simbolul principal = š (s cu caron), ca în cuvintele din coloană; zh trece în casetă
  'd-hat': 'đ',            // -ed → /t/: simbolul = đ (d tăiat) peste tot (cap, buton, pește, bulă); fără casetă „= đ”
  'gh-ph-f': 'f',          // butonul/bula arată „f”; doar peștele poartă gh/ph (vezi fishLabelFor)
}

export function symbolView(lesson: Lesson2Display): SymbolView {
  const text = TEXT_BY_ID[lesson.id] ?? lesson.letter
  const bands = bandsFor(lesson.id)
  if (bands) return { text, color: lesson.color, tricolor: true, bands }
  if (lesson.id === 'syllabic-lm') return { text, color: '#ffffff', whiteOutlined: true }
  if (CONSONANT_IDS.has(lesson.id)) return { text, color: CONSONANT_BLACK }
  return { text, color: lesson.color }
}

// Culoarea corpului peștelui / a butonului: consoanele negre, restul ca în lesson.color.
export function bodyColorFor(lesson: Lesson2Display): string {
  return CONSONANT_IDS.has(lesson.id) ? CONSONANT_BLACK : lesson.color
}

// Stil de text pentru „alb cu chenar negru” (l̩/m̩).
export const WHITE_OUTLINED_TEXT_STYLE = {
  color: '#fff',
  WebkitTextStroke: '1.2px #000',
  paintOrder: 'stroke fill',
} as const

// Jocul cu peștii: pe pește, pe butoane și în bula vulpii apar simbolurile de bază „s” (coloana c→/s/) și „t”
// (coloana -ed→/t/); ƈ și đ rămân în coloană și în cuvinte (nu la simbolul din joc).
const GAME_TEXT_BY_ID: Record<string, string> = { 'c-hook': 's', 'd-hat': 't' }
export function gameSymbolView(lesson: Lesson2Display): SymbolView {
  const sv = symbolView(lesson)
  const t = GAME_TEXT_BY_ID[lesson.id]
  return t ? { ...sv, text: t } : sv
}

// Simbolul VECHI (scrierea obișnuită a sunetului), pentru lecțiile al căror simbol EiC e nou.
// Cardul „Un sunet nou” și cardurile Challenge arată „vechi (nou)”, ex. „s (ƈ)”; butoanele din joc arată doar simbolul nou.
export const OLD_SYMBOL_BY_ID: Record<string, string> = {
  dj: 'j', 'dot-z': 'z', 'ring-gz': 'gz', 'tilde-v': 'v', w: 'w', zh: 'zh', 'c-hook': 's', 'd-hat': 't',
}
export function oldNewText(lesson: Lesson2Display): string {
  const nu = symbolView(lesson).text
  const old = OLD_SYMBOL_BY_ID[lesson.id]
  return old && old !== nu ? `${old} (${nu})` : nu
}
// Pentru cardurile Challenge: textul „/z/” → „/z/ (ṡ)” (cheia = sunetul vechi, între slash-uri).
const CHALLENGE_NEW_BY_SAY: Record<string, string> = {
  '/j/': 'ğ', '/z/': 'ṡ', '/gz/': 'x\u030A', '/zh/': 'š', '/s/': 'ƈ', '/t/': 'đ',
}
export function challengeSay(say: string): string {
  const nu = CHALLENGE_NEW_BY_SAY[say]
  return nu ? `${say} (${nu})` : say
}
