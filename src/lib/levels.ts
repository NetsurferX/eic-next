// ── Fixed lesson data — colours match the canonical EiC sound map exactly ──
// (see lib/rules/colors.ts — SOUND_COLORS is the single source of truth)
// Shared between the /learn page and the landing-page level teaser, so both
// always agree on level names, colours and progress math.
export type Accent = 'en-GB' | 'en-US'

export interface LessonWord {
  text: string
  mark: string   // substring of `text` that carries the target sound — only this part gets coloured
  accent?: Accent   // override, dacă diferă de accentul coloanei (ex. cuvinte cu æn/æm)
}

export interface Lesson {
  id: string
  letter: string     // sound shown at the top of the column — no slashes
  color: string
  tabLabel: string   // Romanian colour-name shown on the tabs
  accent?: Accent    // implicit 'en-US' dacă lipsește
  words: LessonWord[]
  // Notă explicativă pentru începători, afișată o singură dată (prin
  // FoxHelper) prima dată când lecția devine activă — NU schimbă nimic în
  // randare/audio, e strict o analogie pedagogică (ex. th=t, dh=d — cf.
  // cărții: "Pentru începători: dh=d (dor, dop), iar th=t (tot, tapet)",
  // exemple ROMÂNEȘTI, nu englezești — deci nu-i o transformare reală a
  // sunetului englez, doar un sprijin temporar de apropiere).
  beginnerNote?: string
  // Cuvânt-purtător scurt folosit DOAR de OnboardingSoundIntro (etapa
  // "matching" — cercul/pătratul care vibrează), ca aproximare TTS a
  // sunetului izolat: Web Speech API nu poate sintetiza direct un fonem
  // IPA pur (ar citi simbolul ca literă din alfabet), deci folosim cel
  // mai scurt cuvânt englezesc real care se apropie de sunetul curat
  // (ex. "eye" pentru /aɪ/, "ooh" pentru /uː/). NU afectează randarea/
  // motorul — e strict pedagogic, pentru demo-ul de deschidere a coloanei.
  // Absent → componenta cade back pe exampleWord (primul cuvânt din
  // lecție), potrivit pentru coloanele de consoane unde o aproximare de
  // sunet izolat n-ar avea sens (sh, ch, dj, th, consoane silabice etc.).
  matchWord?: string
}

// A level is a set of columns (rules) — USUALLY 4, but not fixed any more
// (Nivelul 5 are 1, Nivelul 6 are 2): finishing all of a level's columns
// unlocks the next level's columns. colUnlocked/starsEarned in page.tsx are
// now sized dynamically from level.lessons.length, not hardcoded to 4.
// TO ADD A NEW LEVEL: append a Level object here — everything else (progress
// state, unlock logic, animations) is driven off LEVELS.length automatically.
export interface Level {
  id: string
  name: string        // shown under the title, e.g. "Nivelul 2 · Alte vocale"
  lessons: Lesson[]    // always 4
}

export const LEVELS: Level[] = [
  {
    id: 'lvl1',
    name: 'Lecția 1 · Vocale scurte',
    lessons: [
      {
        id: 'a', letter: 'a', color: '#008E40', tabLabel: 'Verde', matchWord: 'ah',
        words: [
          { text: 'dark',   mark: 'a' },
          { text: 'cart',   mark: 'a' },
          { text: 'father', mark: 'a' },
          { text: 'star',   mark: 'a' },
          { text: 'farm',   mark: 'a' },
          { text: 'hard',   mark: 'a' },
        ],
      },
      {
        id: 'e', letter: 'e', color: '#EE5B00', tabLabel: 'Portocaliu', matchWord: 'egg',
        words: [
          { text: 'bed',    mark: 'e' },
          { text: 'head',   mark: 'ea' },
          { text: 'said',   mark: 'ai' },
          { text: 'friend', mark: 'ie' },
          { text: 'left',   mark: 'e' },
          { text: 'red',    mark: 'e' },
        ],
      },
      {
        id: 'o', letter: 'o', color: '#FF70B8', tabLabel: 'Roz', matchWord: 'odd',
        // Coloana /o/ — accent britanic (regula 6 din EiC — /learn — Modificări de implementat)
        accent: 'en-GB',
        words: [
          { text: 'hot',   mark: 'o' },
          { text: 'top',   mark: 'o' },
          { text: 'not',   mark: 'o' },
          { text: 'clock', mark: 'o' },
          { text: 'dog',   mark: 'o' },
          { text: 'box',   mark: 'o' },
        ],
      },
      {
        id: 'i', letter: 'i', color: '#CC0000', tabLabel: 'Roșu', matchWord: 'it',
        words: [
          { text: 'big',  mark: 'i' },
          { text: 'she',  mark: 'e' },
          { text: 'meet', mark: 'ee' },
          { text: 'sea',  mark: 'ea' },
          { text: 'hit',  mark: 'i' },
          { text: 'list', mark: 'i' },
        ],
      },
    ],
  },
  {
    id: 'lvl2',
    name: 'Lecția 2 · Alte vocale',
    lessons: [
      {
        id: 'u', letter: 'uː', color: '#7030A0', tabLabel: 'Mov', matchWord: 'u',
        words: [
          { text: 'moon', mark: 'oo' },
          { text: 'food', mark: 'oo' },
          { text: 'room', mark: 'oo' },
          { text: 'soon', mark: 'oo' },
          { text: 'book', mark: 'oo' },
          { text: 'good', mark: 'oo' },
        ],
      },
      {
        id: 'schwa', letter: 'ə', color: '#000000', tabLabel: 'Negru', matchWord: 'uh',
        // schwa cu r (/ɜːr/), imediat după u (coloana ỷ roșu urmează după ea): vocala se scrie er / ur / ir / ear — her, fur, bird, search, church.
        // Motorul randează deja aceste cuvinte cu vocala ca schwa, în negru; `mark` = vocala + r.
        words: [
          { text: 'her',    mark: 'er' },
          { text: 'fur',    mark: 'ur' },
          { text: 'bird',   mark: 'ir' },
          { text: 'search', mark: 'ear' },
          { text: 'church', mark: 'ur' },
        ],
      },
      {
        id: 'ae', letter: 'æ', color: '#00A2E0', tabLabel: 'Bleu', matchWord: 'æ',
        // Coloana æ — accent britanic (regula 6). Cuvintele cu æn/æm (man, hand)
        // sunt oricum acoperite de accentul coloanei; word.accent rămâne
        // disponibil pentru un eventual cuvânt cu æn/æm dintr-o ALTĂ coloană.
        accent: 'en-GB',
        words: [
          { text: 'cat',  mark: 'a' },
          { text: 'hat',  mark: 'a' },
          { text: 'bag',  mark: 'a' },
          { text: 'man',  mark: 'a' },
          { text: 'sad',  mark: 'a' },
          { text: 'hand', mark: 'a' },
        ],
      },
      {
        // ỷ = ỉ — oɪ: al doilea semn are cârlig; y → ỷ (boy, toy, enjoy), i → ỉ (coin, voice, point).
        id: 'y', letter: 'oɪ', color: '#CC0000', tabLabel: 'Roșu', matchWord: 'oy',
        words: [
          { text: 'boy',   mark: 'oy' },
          { text: 'coin',  mark: 'oi' },
          { text: 'toy',   mark: 'oy' },
          { text: 'voice', mark: 'oi' },
          { text: 'enjoy', mark: 'oy' },
          { text: 'point', mark: 'oi' },
        ],
      },
      {
        // /w/ = ű — simbol negru; litera u cu sunetul /w/ se scrie ű (negru): queen, quick, suave…
        // Doar cuvinte în care u = /w/ (verificat cu motorul); vocalele își păstrează culoarea lor
        // (quick: i roșu, suave: a verde). Cuvintele cu w scris w (want, watch…) sunt în coloana „wa”.
        id: 'w', letter: 'w', color: '#000000', tabLabel: 'Negru', matchWord: 'w',
        accent: 'en-GB',
        words: [
          { text: 'quick',    mark: 'u' },
          { text: 'queen',    mark: 'u' },
          { text: 'suave',    mark: 'u' },
          { text: 'language', mark: 'u' },
          { text: 'penguin',  mark: 'u' },
          { text: 'persuade', mark: 'u' },
        ],
      },
      {
        id: 'ei', letter: 'eỷ', color: '#0041B3', tabLabel: 'Bleumarin', matchWord: 'eỷ',
        words: [
          { text: 'day',  mark: 'ay' },
          { text: 'name', mark: 'a' },
          { text: 'rain', mark: 'ai' },
          { text: 'play', mark: 'ay' },
          { text: 'gate', mark: 'a' },
          { text: 'wait', mark: 'ai' },
        ],
      },
      {
        // Header simbol: ə + U+200D (SYLLABIC_MARKER, engine/display.ts) + ʊ —
        // aceeași convenție ca segment.ts pentru diftongul əʊ/oʊ. `color`
        // NU mai e galben plat (#FCD116 era doar banda din mijloc a
        // tricolorului, un placeholder rămas de dinainte să existe
        // gradientul) — engine/display.ts randează acest sunet mereu cu
        // tricolorul românesc (albastru/galben/roșu), niciodată o culoare
        // unică. `color` rămâne totuși un hex SIMPLU (nu un gradient),
        // fiindcă e folosit peste tot în globals.css prin color-mix(), care
        // nu acceptă un gradient ca argument — deci am ales #CE1126 (roșu),
        // aceeași culoare pe care display.ts o folosește deja ca
        // TRICOLOR_UNDERLINE_COLOR, adică "ancora" convențională a acestui
        // sunet. Fundalul cromatic REAL, cu toate trei benzile, apare pe
        // cuvinte (MarkedWord), pe litera din capul coloanei, pe butonul
        // "Repetă" și pe cupă — vezi lib/tricolorStyle.ts (TRICOLOR_BANDS /
        // TRICOLOR_CSS_HORIZONTAL) și /learn/page.tsx (lessonId === 'ou').
        id: 'ou', letter: 'ə\u200Dʊ', color: '#CE1126', tabLabel: 'Tricolor', matchWord: 'oh',
        words: [
          { text: 'go',   mark: 'o' },
          { text: 'boat', mark: 'oa' },
          { text: 'low',  mark: 'ow' },
          { text: 'home', mark: 'o' },
          { text: 'snow', mark: 'ow' },
          { text: 'show', mark: 'ow' },
        ],
      },
      {
        id: 'au', letter: 'aʊ', color: '#23D300', tabLabel: 'Verde deschis', matchWord: 'ow',
        words: [
          { text: 'loud',  mark: 'ou' },
          { text: 'cow',   mark: 'ow' },
          { text: 'house', mark: 'ou' },
          { text: 'now',   mark: 'ow' },
          { text: 'mouth', mark: 'ou' },
          { text: 'down',  mark: 'ow' },
        ],
      },
    ],
  },
  {
    id: 'lvl3',
    name: 'Lecția 3 · Diftongi',
    lessons: [
      {
        id: 'ju', letter: 'ỷu', color: '#833C0B', tabLabel: 'Maro', matchWord: 'you',
        words: [
          { text: 'cute',     mark: 'u' },
          { text: 'music',    mark: 'u' },
          { text: 'use',      mark: 'u' },
          { text: 'computer', mark: 'u' },
          { text: 'human',    mark: 'u' },
          { text: 'few',      mark: 'ew' },
        ],
      },
      {
        id: 'ai', letter: 'aỷ', color: '#1581AF', tabLabel: 'Albastru', matchWord: 'eye',
        words: [
          { text: 'night', mark: 'i' },
          { text: 'my',    mark: 'y' },
          { text: 'time',  mark: 'i' },
          { text: 'like',  mark: 'i' },
          { text: 'high',  mark: 'igh' },
          { text: 'five',  mark: 'i' },
        ],
      },
    ],
  },
  {
    id: 'lvl4',
    name: 'Lecția 4 · Consoane speciale',
    // 4 coloane noi, alese pentru categoriile de consoane cu tratament
    // GRAFIC distinct (nu culoare — consoanele EiC sunt aproape toate negre,
    // §3.1). Culorile coloanelor de mai jos sunt accente de UI (nu au
    // corespondent în colors.ts).
    lessons: [
      {
        id: 'sh', letter: 'ʃ', color: '#7030A0', tabLabel: 'Mov', matchWord: 'ʃ',
        words: [
          { text: 'shoe',   mark: 'sh' },
          { text: 'mission', mark: 'ss' },
          { text: 'nation', mark: 'ti' },
          { text: 'sure',   mark: 's' },
          { text: 'ocean',  mark: 'ce' },
          { text: 'sugar',  mark: 's' },
        ],
      },
      {
        id: 'ch', letter: 'tʃ', color: '#EE5B00', tabLabel: 'Portocaliu', matchWord: 'ch',
        words: [
          { text: 'church',  mark: 'ch' },
          { text: 'nature',  mark: 't' },     // /neɪtʃə/: a albastru (ey), ẗ (t cu două puncte = /tʃ/)
          { text: 'match',   mark: 'tch' },
          { text: 'catch',   mark: 'tch' },
          { text: 'kitchen', mark: 'tch' },
          { text: 'chair',   mark: 'ch' },
          { text: 'teacher', mark: 'ch' },
        ],
      },
      {
        id: 'dj', letter: 'dʒ', color: '#008E40', tabLabel: 'Verde', matchWord: 'j',
        words: [
          { text: 'jam',     mark: 'j' },
          { text: 'bridge',  mark: 'dge' },
          { text: 'giraffe', mark: 'g' },
          { text: 'magic',   mark: 'g' },
          { text: 'danger',  mark: 'g' },
          { text: 'soldier', mark: 'di' },
        ],
      },
      {
        id: 'th', letter: 'θ/ð', color: '#00A2E0', tabLabel: 'Bleu', matchWord: 'th',
        beginnerNote: 'Pentru începători: dacă încă nu-ți iese sunetul englezesc, poți citi „th" surd (thief, north) ca „t" românesc (tot, tapet), și „th" sonor (the, weather) ca „d" românesc (dor, dop) — un sprijin temporar, nu sunetul real englezesc.',
        words: [
          { text: 'think',   mark: 'th' },
          { text: 'thief',   mark: 'th' },
          { text: 'north',   mark: 'th' },
          { text: 'south',   mark: 'th' },
          { text: 'tooth',   mark: 'th' },
          { text: 'mouth',   mark: 'th' },
        ],
      },
      {
        // th sonor (/ð/): this, that, mother, father, weather, though. Cuvintele vocite au trecut aici din coloana th.
        id: 'dh', letter: 'ð', color: '#00A2E0', tabLabel: 'Bleu (sonor)', matchWord: 'this',
        beginnerNote: 'Pentru începători: dacă încă nu-ți iese sunetul englezesc, poți citi „th\" sonor (this, mother) ca „d\" românesc (dor, dop) — un sprijin temporar, nu sunetul real englezesc.',
        words: [
          { text: 'this',    mark: 'th' },
          { text: 'that',    mark: 'th' },
          { text: 'mother',  mark: 'th' },
          { text: 'father',  mark: 'th' },
          { text: 'weather', mark: 'th' },
          { text: 'though',  mark: 'th' },
        ],
      },
    ],
  },
  {
    id: 'lvl5',
    name: 'Lecția 5 · Consoane vocalice',
    // O singură coloană combinată (nu separat pe l/m — efectul vizual e
    // identic, alb-cu-chenar, deci n-are sens didactic să fie predate ca
    // „sunete" diferite). Necesită detectorul general din
    // engine/syllabicConsonants.ts, conectat în WordRenderer.tsx.
    lessons: [
      {
        id: 'syllabic-lm', letter: 'l̩/m̩', color: '#000000', tabLabel: 'Negru (alb-chenar)', matchWord: 'ə',
        words: [
          { text: 'little', mark: 'le' },
          { text: 'table',  mark: 'le' },
          { text: 'apple',  mark: 'le' },
          { text: 'uncle',  mark: 'le' },
          { text: 'handle', mark: 'le' },
          { text: 'rhythm', mark: 'm' },
          { text: 'chasm',  mark: 'm' },
          { text: 'prism',  mark: 'm' },
        ],
      },
    ],
  },
  {
    id: 'lvl6',
    name: 'Lecția 6 · Litere cu semn diacritic',
    // 2 coloane mici — atât cât există în surse verificate (fotografii ale
    // cărții, §3.3/§3.4).
    lessons: [
      {
        id: 'dot-z', letter: 'ṡ', color: '#000000', tabLabel: 'Negru (punct)', matchWord: 'z',
        words: [
          { text: 'is',    mark: 's' },
          { text: 'rose',  mark: 's' },
          { text: 'dessert', mark: 'ss' },
          { text: 'Xena',  mark: 'X' },
        ],
      },
      {
        id: 'ring-gz', letter: 'x̊', color: '#000000', tabLabel: 'Negru (inel)',
        words: [
          { text: 'exam',    mark: 'x' },
          { text: 'example', mark: 'x' },
          { text: 'exactly', mark: 'x' },
        ],
      },
      {
        // f → /v/ — f cu tildă (ᵮ): of, thereof; Stephen (ph → /v/, rămâne „ph” în spec).
        id: 'tilde-v', letter: 'ᵮ', color: '#000000', tabLabel: 'Negru (tildă)',
        words: [
          { text: 'of',      mark: 'f' },
          { text: 'thereof', mark: 'f' },
          { text: 'Stephen', mark: 'ph' },
        ],
      },
    ],
  },
  {
    id: 'lvl7',
    name: 'Lecția 7 · Consoane din carte',
    // 4 coloane, direct din fotografiile cărții (§3.4). ğ/t̂/ẗ din aceleași
    // poze NU au coloane proprii — sunt exact /dʒ//ʃ//tʃ/ deja predate în
    // Nivelul 4, doar altă ortografie; considerate redundante.
    lessons: [
      {
        id: 'd-hat', letter: 'đ', color: '#833C0B', tabLabel: 'Maro', matchWord: 't',
        // -ed surd (/t/) — looked, reaped, shocked, helped, laughed, kissed.
        words: [
          { text: 'looked',  mark: 'ed' },
          { text: 'reaped',  mark: 'ed' },
          { text: 'shocked', mark: 'ed', accent: 'en-GB' },   // RP /ʃɒkt/: o roz (în US ar fi /ʃɑkt/)
          { text: 'helped',  mark: 'ed' },
          { text: 'laughed', mark: 'ed' },
          { text: 'kissed',  mark: 'ed' },
        ],
      },
      {
        id: 'c-hook', letter: 'ƈ', color: '#CC0000', tabLabel: 'Roșu', matchWord: 's',
        // c → /s/ — cent, force, mercy, circle, dance, since.
        words: [
          { text: 'cent',   mark: 'c' },
          { text: 'force',  mark: 'c' },
          { text: 'mercy',  mark: 'c' },
          { text: 'circle', mark: 'c' },
          { text: 'dance',  mark: 'c' },
          { text: 'since',  mark: 'c' },
        ],
      },
      {
        id: 'gh-ph-f', letter: 'gh/ph', color: '#23D300', tabLabel: 'Verde deschis', matchWord: 'f',
        // gh/ph → /f/ — alphabet, laugh, tough, rough, phone, graph.
        words: [
          { text: 'alphabet', mark: 'ph' },
          { text: 'laugh',    mark: 'gh' },
          { text: 'tough',    mark: 'gh' },
          { text: 'rough',    mark: 'gh' },
          { text: 'phone',    mark: 'ph' },
          { text: 'graph',    mark: 'ph' },
        ],
      },
      {
        id: 'zh', letter: 'š', color: '#4472C4', tabLabel: 'Albastru', matchWord: 'zh',
        // /ʒ/ — pleasure, measure, confusion, vision, treasure, television.
        words: [
          { text: 'pleasure',   mark: 's' },
          { text: 'measure',    mark: 's' },
          { text: 'confusion',  mark: 'si' },
          { text: 'vision',     mark: 'si' },
          { text: 'treasure',   mark: 's' },
          { text: 'television', mark: 'si' },
        ],
      },
    ],
  },
  {
    id: 'lvl8',
    name: 'Lecția 8 · Vocale suplimentare',
    lessons: [
      {
        // /wɒ/ — simbolul „wa" e în trei benzi negru–galben–negru (vezi bandsFor în lib/tricolorStyle.ts).
        // Accent britanic: ɒ (în americană „wa-" iese /wɑ/). matchWord 'wa' = înregistrarea din speak.ts.
        id: 'wa', letter: 'wa', color: '#000000', tabLabel: 'Negru-galben', matchWord: 'wa',
        accent: 'en-GB',
        words: [
          { text: 'once',  mark: 'o' },
          { text: 'watch', mark: 'wa' },
          { text: 'wash',  mark: 'wa' },
          { text: 'swan',  mark: 'wa' },
          { text: 'swamp', mark: 'wa' },
          { text: 'wasp',  mark: 'wa' },
        ],
      },
    ],
  },
]

export const STORAGE_KEY = 'eic-lesson-progress-v6'   // bumped — v5 saves are shaped for the old 3-level/4-column-per-level LEVELS array; Nivelurile 4-8 (variable column counts) need a fresh shape
// Crește la fiecare reordonare a coloanelor; salvările fără ea sunt migrate după id-ul lecției.
export const LAYOUT_VERSION = 3
export const REPS_PER_LESSON = 3   // 3 repetări automate per coloană (era 5)

export interface SavedProgress {
  levelIndex: number
  unlockedLevels: boolean[]
  colUnlocked: boolean[][]
  starsEarned: number[][]
  active: number
  allDone: boolean
  layout?: number   // versiunea ordinii coloanelor în care a fost făcută salvarea (vezi LAYOUT_VERSION)
}

// ── Migrare a progresului salvat după mutarea coloanelor schwa, ỷ (id „y”, fost „oi”) și w după u ──
// Progresul se ține pe INDICI (nivel, coloană), deci o salvare făcută cu ordinea veche ar fi citită strâmb.
// Recunoaștem salvările vechi după lungimea rândului nivelului 2 (4 coloane înainte, acum mai multe),
// le aducem întâi la forma veche (inclusiv variantele și mai vechi: fără schwa / cu coloana „o” rotică),
// apoi mutăm valorile după id-ul lecției în ordinea nouă. Idempotentă: o salvare nouă trece neatinsă.
const OLD_LAYOUT: string[][] = [
  ['a', 'e', 'o', 'i'],
  ['ae', 'u', 'ou', 'ei'],
  ['ju', 'ai', 'au', 'y', 'schwa'],
  ['sh', 'ch', 'dj', 'th'],
  ['syllabic-lm'],
  ['dot-z', 'ring-gz'],
  ['d-hat', 'c-hook', 'gh-ph-f', 'zh'],
  ['w', 'wa'],
]

function migrateFromOldLayout(saved: Partial<SavedProgress>): Partial<SavedProgress> {
  const probe = saved.starsEarned ?? saved.colUnlocked
  const oldLvl2Len = OLD_LAYOUT[1].length
  if (probe?.[1]?.length !== oldLvl2Len || LEVELS[1].lessons.length === oldLvl2Len) return saved

  const toOld = <T,>(rows: T[][] | undefined, fill: (l: number, c: number) => T): T[][] => {
    const x = (rows ?? []).map(r => r.slice())
    if (x[2]?.length === 4) x[2].push(fill(2, 4))      // salvare dinaintea coloanei schwa
    if (x[7]?.length === 3) x[7].shift()                // salvare cu coloana „o” rotică (eliminată)
    return OLD_LAYOUT.map((ids, li) => ids.map((_, ci) => x[li]?.[ci] ?? fill(li, ci)))
  }
  const toNew = <T,>(old: T[][], fill: (l: number, c: number) => T): T[][] => {
    const byId = new Map<string, T>()
    OLD_LAYOUT.forEach((ids, li) => ids.forEach((id, ci) => byId.set(id, old[li][ci])))
    return LEVELS.map((lvl, li) => lvl.lessons.map((l, ci) => (byId.has(l.id) ? (byId.get(l.id) as T) : fill(li, ci))))
  }

  const out: Partial<SavedProgress> = { ...saved }
  if (saved.starsEarned) out.starsEarned = toNew(toOld(saved.starsEarned, () => 0), () => 0)
  if (saved.colUnlocked) {
    const cols = toNew(toOld(saved.colUnlocked, (l, c) => l === 0 && c === 0), (l, c) => l === 0 && c === 0)
    // coloanele mutate în fața uneia deja deblocate se deblochează și ele (stele 0), ca să nu rămână găuri în lanț
    out.colUnlocked = cols.map(row => { const last = row.lastIndexOf(true); return row.map((v, c) => v || c < last) })
  }
  if (saved.levelIndex !== undefined && saved.active !== undefined) {
    const oldLi = Math.min(Math.max(saved.levelIndex, 0), OLD_LAYOUT.length - 1)
    const rawLen = saved.starsEarned?.[oldLi]?.length ?? saved.colUnlocked?.[oldLi]?.length
    const act = oldLi === 7 && rawLen === 3 ? saved.active - 1 : saved.active
    const id = OLD_LAYOUT[oldLi]?.[Math.max(act, 0)]
    const li = LEVELS.findIndex(lvl => lvl.lessons.some(l => l.id === id))
    if (id && li >= 0) { out.levelIndex = li; out.active = LEVELS[li].lessons.findIndex(l => l.id === id) }
  }
  return out
}

// ── Migrare după reordonări de coloane ──
// Progresul se ține pe INDICI (nivel, coloană), deci după orice reordonare salvările vechi se remapează după id-ul lecției.
// v2 (fără câmpul `layout`): Lecția 2 = ae u schwa y w ou ei, Lecția 3 = ju ai au (7 + 3 coloane).
// v2b (fără `layout`): Lecția 2 = ae u schwa y w ei ou au, Lecția 3 = ju ai (8 + 2 coloane) — dinainte de „æ după schwa”.
// v3 (curentă): Lecția 2 = u schwa ae y w ei ou au. Salvările noi poartă `layout: 3` și trec neatinse.
const REST_LAYOUT: string[][] = [
  ['sh', 'ch', 'dj', 'th'],
  ['syllabic-lm'],
  ['dot-z', 'ring-gz'],
  ['d-hat', 'c-hook', 'gh-ph-f', 'zh'],
  ['w', 'wa'],
]
const LAYOUT_V2: string[][] = [['a', 'e', 'o', 'i'], ['ae', 'u', 'schwa', 'y', 'w', 'ou', 'ei'], ['ju', 'ai', 'au'], ...REST_LAYOUT]
const LAYOUT_V2B: string[][] = [['a', 'e', 'o', 'i'], ['ae', 'u', 'schwa', 'y', 'w', 'ei', 'ou', 'au'], ['ju', 'ai'], ...REST_LAYOUT]

function remapByIds(saved: Partial<SavedProgress>, prev: string[][]): Partial<SavedProgress> {
  const toNew = <T,>(rows: T[][], fill: (l: number, c: number) => T): T[][] => {
    const byId = new Map<string, T>()
    prev.forEach((ids, li) => ids.forEach((id, ci) => { if (rows[li]?.[ci] !== undefined) byId.set(id, rows[li][ci]) }))
    return LEVELS.map((lvl, li) => lvl.lessons.map((l, ci) => (byId.has(l.id) ? (byId.get(l.id) as T) : fill(li, ci))))
  }
  const out: Partial<SavedProgress> = { ...saved, layout: LAYOUT_VERSION }
  if (saved.starsEarned) out.starsEarned = toNew(saved.starsEarned, () => 0)
  if (saved.colUnlocked) {
    const cols = toNew(saved.colUnlocked, (l, c) => l === 0 && c === 0)
    // coloanele mutate în fața uneia deja deblocate se deblochează și ele, ca să nu rămână găuri în lanț
    out.colUnlocked = cols.map(row => { const last = row.lastIndexOf(true); return row.map((v, c) => v || c < last) })
  }
  if (saved.levelIndex !== undefined && saved.active !== undefined) {
    const id = prev[Math.min(Math.max(saved.levelIndex, 0), prev.length - 1)]?.[Math.max(saved.active, 0)]
    const li = LEVELS.findIndex(lvl => lvl.lessons.some(l => l.id === id))
    if (id && li >= 0) { out.levelIndex = li; out.active = LEVELS[li].lessons.findIndex(l => l.id === id) }
  }
  return out
}

export function migrateSavedProgress(saved: Partial<SavedProgress>): Partial<SavedProgress> {
  if (saved.layout === LAYOUT_VERSION) return saved
  const a = migrateFromOldLayout(saved)               // salvări foarte vechi → direct în ordinea curentă
  if (a !== saved) return { ...a, layout: LAYOUT_VERSION }
  const rows = saved.starsEarned ?? saved.colUnlocked
  const l2 = rows?.[1]?.length, l3 = rows?.[2]?.length
  if (l2 === LAYOUT_V2[1].length && l3 === LAYOUT_V2[2].length) return remapByIds(saved, LAYOUT_V2)
  if (l2 === LAYOUT_V2B[1].length && l3 === LAYOUT_V2B[2].length) return remapByIds(saved, LAYOUT_V2B)
  return saved
}

export function parseSavedProgress(raw: string): Partial<SavedProgress> {
  return migrateSavedProgress(JSON.parse(raw) as Partial<SavedProgress>)
}


// ── Egalitatea răspunsurilor (jocurile cu vulpea) ──
// Vulpea pronunță un SUNET, nu o coloană: două lecții sunt „egale” dacă se aud la fel
// (același cuvânt-purtător TTS + același accent) sau sunt aceeași lecție. Astfel un buton
// care redă același sunet ca peștele/balonul nu mai e socotit greșit doar pentru că are alt id.
export function soundKey(l: Lesson): string {
  const spoken = (l.matchWord ?? l.words[0]?.text ?? l.letter).toLowerCase()
  return `${l.accent ?? 'en-US'}|${spoken}`
}
export function sameSound(a: Lesson, b: Lesson): boolean {
  return a.id === b.id || soundKey(a) === soundKey(b)
}
