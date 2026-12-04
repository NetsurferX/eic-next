'use client'

// Paleta de consoane a mesei de lucru (varianta nativă a butoanelor din captură).
// Casetă albă cu chenar gri, simbolul EiC deasupra și /sunetul/ dedesubt.
// La apăsare se redă sunetul (același accent ca în lecții).

import { useEffect, useState } from 'react'
import { LEVELS } from '@/lib/levels'
import { speakWord, warmUpVoices } from '@/lib/speak'
import s from './ConsonantPalette.module.css'

interface Btn {
  id: string
  text: string          // simbolul EiC afișat
  ipa: string           // /sunetul/ de sub simbol
  lesson?: string       // id-ul lecției din levels.ts (sunet + accent)
  word?: string         // cuvânt de rostit, dacă nu vine din lecție
}

const BUTTONS: Btn[] = [
  { id: 'c-hook', text: 'ƈ', ipa: '/s/', lesson: 'c-hook' },
  { id: 'd-hat', text: 'đ', ipa: '/t/', lesson: 'd-hat' },
  { id: 'v-tilde', text: 'ᵮ', ipa: '/v/', lesson: 'tilde-v' },
  { id: 'g-caron', text: 'ğ', ipa: '/j/', lesson: 'dj' },
  { id: 'gh-ph', text: 'gh | ph', ipa: '/f/', lesson: 'gh-ph-f' },
  { id: 'schwa-plus', text: 'ə+', ipa: '/ə/', lesson: 'syllabic-lm' },
  { id: 'dot-z', text: 'ṡ', ipa: '/z/', lesson: 'dot-z' },
  { id: 'zh', text: 'š', ipa: '/zh/', lesson: 'zh' },
  { id: 'sh', text: 'ŝ', ipa: '/sh/', lesson: 'sh' },
  { id: 'ch', text: 'ẗ', ipa: '/ch/', lesson: 'ch' },
  { id: 'dh', text: 'th', ipa: '/dh/', lesson: 'dh' },
  { id: 'th', text: 'tɦ', ipa: '/th/', word: 'think' },
  { id: 'x-ring', text: 'x\u030A', ipa: '/x/', lesson: 'ring-gz', word: 'exam' },
]

function lessonById(id: string) {
  for (const lvl of LEVELS) for (const l of lvl.lessons) if (l.id === id) return l
  return null
}

export default function ConsonantPalette({ fill, side, onPress }: {
  fill?: boolean; side?: boolean
  // apasă butonul din eic-self (după id); true = s-a ocupat el de sunet
  onPress?: (id: string, symbol: string) => boolean | Promise<boolean>
}) {
  const [playing, setPlaying] = useState<string | null>(null)
  useEffect(() => { warmUpVoices() }, [])

  async function play(b: Btn) {
    if (onPress && await onPress(b.id, b.text)) {
      setPlaying(b.id)
      setTimeout(() => setPlaying(p => (p === b.id ? null : p)), 350)
      return
    }
    const l = b.lesson ? lessonById(b.lesson) : null
    const word = b.word ?? l?.matchWord
    if (!word) return
    setPlaying(b.id)
    const { promise } = speakWord(word, { accent: l?.accent ?? 'en-US' })
    void promise.then(() => setPlaying(p => (p === b.id ? null : p)))
  }

  return (
    <div className={[s.card, fill ? s.fill : '', side ? s.side : ''].filter(Boolean).join(' ')}>
      {BUTTONS.map(b => (
        <button
          key={b.id}
          type="button"
          className={[s.btn, playing === b.id ? s.on : ''].filter(Boolean).join(' ')}
          onClick={() => play(b)}
          aria-label={`${b.text} ${b.ipa}`}
        >
          <span className={b.text.length > 4 ? `${s.sym} ${s.symLong}` : s.sym}>{b.text}</span>
          <span className={s.ipa}>{b.ipa}</span>
        </button>
      ))}
    </div>
  )
}
