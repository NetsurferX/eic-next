// Carduri „Challenge - Read with EiC” pentru lecțiile 2–8 (Lecția 1 are cardul ei scris de mână în BuleleVulpiiOverlay.tsx).
// Fiecare cuvânt e desenat cu motorul EiC (WordRenderer + IPA britanic din lexicon); `range` = literele-țintă din cuvânt.
// Propozițiile folosesc doar sunete deja învățate până la lecția respectivă (ex.: fără s sonor ṡ înainte de Lecția 6).
// IPA = primul variant UK din lexicon.db (fără ZWJ; „laughed” corectat la /lɑːft/, în lexicon e scris /lɑːfd/); „the”, „he”, „xena”, „a” nu au rând UK și au IPA scris de mână.
import type { Accent } from '@/lib/speak'

export interface ChTarget { range: [number, number]; key: string; say: string; accent?: Accent }
export interface ChWord { text: string; ipa: string; targets: ChTarget[]; after: string }
// zhDisplay: litera s sonoră (ʒ) se afișează š — doar pentru Lecția 7
export interface ChallengeDef { sentence: string; words: ChWord[]; zhDisplay?: boolean }

// cheia = id-ul ultimei coloane din lecție (după jocul cu pești de la ea se deschide cardul)
export const CHALLENGES: Record<string, ChallengeDef> = {
  'ei': {
    sentence: 'The cat will play in snow under the moon.',
    words: [
      { text: 'The', ipa: 'ðə', after: ' ', targets: [] },
      { text: 'cat', ipa: 'kˈæt', after: ' ', targets: [{ range: [1, 2], key: 'æ', say: '/æ/', accent: 'en-GB' }] },
      { text: 'will', ipa: 'wˈɪl', after: ' ', targets: [] },
      { text: 'play', ipa: 'plˈeɪ', after: ' ', targets: [{ range: [2, 4], key: 'eỷ', say: '/ei/' }] },
      { text: 'in', ipa: 'ˈɪn', after: ' ', targets: [] },
      { text: 'snow', ipa: 'snˈəʊ', after: ' ', targets: [{ range: [2, 4], key: 'oh', say: '/ou/' }] },
      { text: 'under', ipa: 'ˈʌndɐ', after: ' ', targets: [] },
      { text: 'the', ipa: 'ðə', after: ' ', targets: [] },
      { text: 'moon', ipa: 'mˈuːn', after: '.', targets: [{ range: [1, 3], key: 'u', say: '/u:/' }] },
    ],
  },
  'oi': {
    sentence: 'My cute boy will sing out loud.',
    words: [
      { text: 'My', ipa: 'mˈaɪ', after: ' ', targets: [{ range: [1, 2], key: 'eye', say: '/ai/' }] },
      { text: 'cute', ipa: 'kjˈuːt', after: ' ', targets: [{ range: [1, 2], key: 'you', say: '/ju/' }] },
      { text: 'boy', ipa: 'bˈɔɪ', after: ' ', targets: [{ range: [1, 3], key: 'oy', say: '/oi/' }] },
      { text: 'will', ipa: 'wˈɪl', after: ' ', targets: [] },
      { text: 'sing', ipa: 'sˈɪŋ', after: ' ', targets: [] },
      { text: 'out', ipa: 'ˈaʊt', after: ' ', targets: [{ range: [0, 2], key: 'ow', say: '/au/' }] },
      { text: 'loud', ipa: 'lˈaʊd', after: '.', targets: [{ range: [1, 3], key: 'ow', say: '/au/' }] },
    ],
  },
  'th': {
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
  'syllabic-lm': {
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
  'ring-gz': {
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
  'zh': {
    sentence: 'He helped, laughed and danced with pleasure.', zhDisplay: true,
    words: [
      { text: 'He', ipa: 'hˈiː', after: ' ', targets: [] },
      { text: 'helped', ipa: 'hˈelpt', after: ', ', targets: [{ range: [4, 6], key: 't', say: '/t/' }] },
      { text: 'laughed', ipa: 'lˈɑːft', after: ' ', targets: [{ range: [3, 5], key: 'laughed', say: '/f/' }, { range: [5, 7], key: 't', say: '/t/' }] },
      { text: 'and', ipa: 'ˈænd', after: ' ', targets: [] },
      { text: 'danced', ipa: 'dˈɑːnst', after: ' ', targets: [{ range: [3, 4], key: 'danced', say: '/s/' }, { range: [4, 6], key: 't', say: '/t/' }] },
      { text: 'with', ipa: 'wˈɪð', after: ' ', targets: [] },
      { text: 'pleasure', ipa: 'plˈeʒɐ', after: '.', targets: [{ range: [4, 5], key: 'pleasure', say: '/zh/' }] },
    ],
  },
  'wa': {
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
