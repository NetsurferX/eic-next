// Carduri „Challenge - Read with EiC” pentru lecțiile 2–8 (Lecția 1 are cardul ei scris de mână în BuleleVulpiiOverlay.tsx).
// Fiecare cuvânt e desenat cu motorul EiC (WordRenderer + IPA britanic din lexicon); `range` = literele-țintă din cuvânt.
// Propozițiile folosesc doar sunete deja învățate până la lecția respectivă (ex.: fără s sonor ṡ înainte de Lecția 6).
// IPA = primul variant UK din lexicon.db (fără ZWJ; „laughed” corectat la /lɑːft/, în lexicon e scris /lɑːfd/); „the”, „he”, „xena”, „a” nu au rând UK și au IPA scris de mână.
import type { Accent } from '@/lib/speak'
import { LEVELS } from '@/lib/levels'

export interface ChTarget { range: [number, number]; key: string; say: string; accent?: Accent }
// black: intervale [început, sfârșit) de litere care se desenează negre (ex. r mut din „under”, ca să nu apară estompat)
// speak: textul trimis la sinteza vocală la citirea separată (ex. „thuh” pentru forma slabă /ðə/ a lui „the”)
export interface ChWord { text: string; ipa: string; targets: ChTarget[]; after: string; black?: [number, number][]; speak?: string }
// zhDisplay: litera s sonoră (ʒ) se afișează š — doar pentru Lecția 7
export interface ChallengeDef { sentence: string; words: ChWord[]; zhDisplay?: boolean }

// cheia = id-ul lecției (lvl2…lvl8); cardul se deschide după jocul cu pești de la ULTIMA ei coloană (vezi challengeAfter)
const BY_LEVEL: Record<string, ChallengeDef> = {
  lvl2: {
    sentence: 'The cat will play in snow under the moon.',
    words: [
      { text: 'The', ipa: 'ðə', after: ' ', targets: [{ range: [2, 3], key: 'schwa', say: '/ə/' }], speak: 'thuh' },
      { text: 'cat', ipa: 'kˈæt', after: ' ', targets: [{ range: [1, 2], key: 'æ', say: '/æ/', accent: 'en-GB' }] },
      { text: 'will', ipa: 'wˈɪl', after: ' ', targets: [{ range: [1, 2], key: 'it', say: '/i/' }] },
      { text: 'play', ipa: 'plˈeɪ', after: ' ', targets: [{ range: [2, 4], key: 'eỷ', say: '/ei/' }] },
      { text: 'in', ipa: 'ˈɪn', after: ' ', targets: [{ range: [0, 1], key: 'it', say: '/i/' }] },
      { text: 'snow', ipa: 'snˈəʊ', after: ' ', targets: [{ range: [2, 4], key: 'oh', say: '/ou/' }] },
      { text: 'under', ipa: 'ˈʌndɐ', after: ' ', targets: [{ range: [0, 1], key: 'ah', say: '/a/' }, { range: [3, 4], key: 'schwa', say: '/ə/' }], black: [[4, 5]] },
      { text: 'the', ipa: 'ðə', after: ' ', targets: [{ range: [2, 3], key: 'schwa', say: '/ə/' }], speak: 'thuh' },
      { text: 'moon', ipa: 'mˈuːn', after: '.', targets: [{ range: [1, 3], key: 'u', say: '/u:/' }] },
    ],
  },
  lvl3: {
    sentence: 'My cute boy and bird sing out loud.',
    words: [
      { text: 'My', ipa: 'mˈaɪ', after: ' ', targets: [{ range: [1, 2], key: 'eye', say: '/ai/' }] },
      { text: 'cute', ipa: 'kjˈuːt', after: ' ', targets: [{ range: [1, 2], key: 'you', say: '/ju/' }] },
      { text: 'boy', ipa: 'bˈɔɪ', after: ' ', targets: [{ range: [2, 3], key: 'oy', say: '/oi/' }] },
      { text: 'and', ipa: 'ˈænd', after: ' ', targets: [] },
      { text: 'bird', ipa: 'bˈəːd', after: ' ', targets: [{ range: [1, 2], key: 'bird', say: '/er/' }] },
      { text: 'sing', ipa: 'sˈɪŋ', after: ' ', targets: [] },
      { text: 'out', ipa: 'ˈaʊt', after: ' ', targets: [{ range: [0, 2], key: 'ow', say: '/au/' }] },
      { text: 'loud', ipa: 'lˈaʊd', after: '.', targets: [{ range: [1, 3], key: 'ow', say: '/au/' }] },
    ],
  },
  lvl4: {
    sentence: 'She had chips with jam and thick bread.',
    words: [
      { text: 'She', ipa: 'ʃˈiː', after: ' ', targets: [{ range: [0, 2], key: 'ʃ', say: '/sh/' }] },
      { text: 'had', ipa: 'hˈæd', after: ' ', targets: [] },
      { text: 'chips', ipa: 'tʃˈɪps', after: ' ', targets: [{ range: [0, 2], key: 'chips', say: '/ch/' }] },
      { text: 'with', ipa: 'wˈɪð', after: ' ', targets: [{ range: [2, 4], key: 'th', say: '/th/' }] },
      { text: 'jam', ipa: 'dʒˈæm', after: ' ', targets: [{ range: [0, 1], key: 'j', say: '/j/' }] },
      { text: 'and', ipa: 'ˈænd', after: ' ', targets: [] },
      { text: 'thick', ipa: 'θˈɪk', after: ' ', targets: [{ range: [0, 2], key: 'th', say: '/th/' }] },
      { text: 'bread', ipa: 'bɹˈed', after: '.', targets: [] },
    ],
  },
  lvl5: {
    sentence: 'My uncle will feel the rhythm at the table.',
    words: [
      { text: 'My', ipa: 'mˈaɪ', after: ' ', targets: [] },
      { text: 'uncle', ipa: 'ˈʌŋkəl', after: ' ', targets: [{ range: [3, 5], key: 'uncle', say: '/l/' }] },
      { text: 'will', ipa: 'wˈɪl', after: ' ', targets: [] },
      { text: 'feel', ipa: 'fˈiːl', after: ' ', targets: [] },
      { text: 'the', ipa: 'ðə', after: ' ', targets: [] },
      { text: 'rhythm', ipa: 'ɹˈɪðəm', after: ' ', targets: [{ range: [5, 6], key: 'rhythm', say: '/m/' }] },
      { text: 'at', ipa: 'ˈæt', after: ' ', targets: [] },
      { text: 'the', ipa: 'ðə', after: ' ', targets: [] },
      { text: 'table', ipa: 'tˈeɪbəl', after: '.', targets: [{ range: [3, 5], key: 'table', say: '/l/' }] },
    ],
  },
  lvl6: {
    sentence: 'Xena is busy with an exam today.',
    words: [
      { text: 'Xena', ipa: 'zˈiːnə', after: ' ', targets: [{ range: [0, 1], key: 'Xena', say: '/z/' }] },
      { text: 'is', ipa: 'ˈɪz', after: ' ', targets: [{ range: [1, 2], key: 'is', say: '/z/' }] },
      { text: 'busy', ipa: 'bˈɪzi', after: ' ', targets: [{ range: [2, 3], key: 'busy', say: '/z/' }] },
      { text: 'with', ipa: 'wˈɪð', after: ' ', targets: [] },
      { text: 'an', ipa: 'ˈɐn', after: ' ', targets: [] },
      { text: 'exam', ipa: 'eɡzˈæm', after: ' ', targets: [{ range: [1, 2], key: 'exam', say: '/gz/' }] },
      { text: 'today', ipa: 'tədˈeɪ', after: '.', targets: [] },
    ],
  },
  lvl7: {
    sentence: 'He helped, laughed and danced with pleasure.', zhDisplay: true,
    words: [
      { text: 'He', ipa: 'hˈiː', after: ' ', targets: [] },
      { text: 'helped', ipa: 'hˈelpt', after: ', ', targets: [{ range: [4, 6], key: 't', say: '/t/' }] },
      { text: 'laughed', ipa: 'lˈɑːft', after: ' ', targets: [{ range: [3, 5], key: 'laughed', say: '/f/' }, { range: [5, 7], key: 't', say: '/t/' }] },
      { text: 'and', ipa: 'ˈænd', after: ' ', targets: [] },
      { text: 'danced', ipa: 'dˈɑːnst', after: ' ', targets: [{ range: [3, 4], key: 'danced', say: '/s/' }, { range: [4, 6], key: 't', say: '/t/' }] },
      { text: 'with', ipa: 'wˈɪð', after: ' ', targets: [] },
      { text: 'pleasure', ipa: 'plˈeʒɐ', after: '.', targets: [{ range: [4, 5], key: 'zh', say: '/zh/' }] },
    ],
  },
  lvl8: {
    sentence: 'I want to watch a swan wash.',
    words: [
      { text: 'I', ipa: 'ˈaɪ', after: ' ', targets: [] },
      { text: 'want', ipa: 'wˈɒnt', after: ' ', targets: [{ range: [0, 2], key: 'wa', say: '/wa/' }] },
      { text: 'to', ipa: 'tˈuː', after: ' ', targets: [] },
      { text: 'watch', ipa: 'wˈɒtʃ', after: ' ', targets: [{ range: [0, 2], key: 'wa', say: '/wa/' }] },
      { text: 'a', ipa: 'ə', after: ' ', targets: [] },
      { text: 'swan', ipa: 'swˈɒn', after: ' ', targets: [{ range: [1, 3], key: 'wa', say: '/wa/' }] },
      { text: 'wash', ipa: 'wˈɒʃ', after: '.', targets: [{ range: [0, 2], key: 'wa', say: '/wa/' }] },
    ],
  },
}

/** Cardul Challenge care urmează după coloana `lessonId`, dacă e ultima coloană a unei lecții cu card (Lecțiile 2–8). */
export function challengeAfter(lessonId: string): ChallengeDef | undefined {
  const lvl = LEVELS.find(l => l.lessons[l.lessons.length - 1]?.id === lessonId)
  return lvl ? BY_LEVEL[lvl.id] : undefined
}
