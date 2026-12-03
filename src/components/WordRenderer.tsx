import type { CSSProperties } from 'react'
import type { RenderNode } from '@/lib/renderNode'
import { DEFAULT_CONFIG, applyRegexOverrides } from '@/lib/ruleConfig'
import { resolveDisplay, DIPHTHONG_START, DIPHTHONG_END, applySyllabicConsonantDetection, applySyllabicRDetection } from '@/lib/engine'
import { TRICOLOR_BG_SIZE_Y, TRICOLOR_BG_POSITION_Y } from '@/lib/tricolorStyle'
import { emitPipelineStage, nodesDiffer } from '@/lib/pipelineTrace'
import { ringify } from '@/components/SymbolText'

interface Props {
  nodes:   RenderNode[]
  wordStr: string
  // Opțional, doar pentru /learn și jocul „Vulpea la pescuit” (valori implicite = comportament neschimbat):
  //  flatSimple — vocalele cu gradient 70/30 spre negru (ɒ, ʌ, ɪ, ʊ) se desenează într-o singură culoare plată.
  //  pulseRange — [început, sfârșit) în literele cuvântului: nodurile care ating intervalul se desenează
  //               neutru + clasa `eic-pulse` (animația o definește părintele). Folosit la nivelul 3.
  flatSimple?: boolean
  blackD?: boolean
  pulseRange?: [number, number] | [number, number][]   // un interval sau mai multe (ex. ambele „ch" din church)
  //  pulseKeep — cu pulseRange: nodurile din interval își păstrează culorile (nu devin neutre) și primesc clasa `eic-pulse-keep`.
  pulseKeep?: boolean
  // /ʒ/ lesson: display s as š without bypassing the phonetic color/underline renderer.
  zhDisplay?: boolean
  // In the Read-with-EiC challenge, lift only the target letter(s) inside a multi-letter phoneme node.
  pulseLiftLetters?: boolean
}

// ── Tricolor (/əʊ/) vertical-gradient calibration ──────────────────────────
// Moved to lib/tricolorStyle.ts (see there for the full derivation) so the
// /learn page's hand-curated "ou" column can share the exact same
// calibration instead of re-deriving its own copy.

export default function WordRenderer({ nodes, wordStr, flatSimple = false, blackD = false, pulseRange, pulseKeep = false, zhDisplay = false, pulseLiftLetters = false }: Props) {
  // NOTE: split out + traced (each step reports to /debug/graph's live
  // view via pipelineTrace.ts) at Dorel's explicit request. Purely
  // additive — same three calls, same order, same output as before;
  // emitPipelineStage() no-ops outside the browser and never throws.
  const afterSyllabicConsonants = applySyllabicConsonantDetection(nodes)
  emitPipelineStage(wordStr, 'syllabicConsonants', nodesDiffer(nodes, afterSyllabicConsonants))

  const syllabicNodes = applySyllabicRDetection(afterSyllabicConsonants)
  emitPipelineStage(wordStr, 'syllabicR', nodesDiffer(afterSyllabicConsonants, syllabicNodes))

  const renderNodes = applyRegexOverrides(wordStr, syllabicNodes, DEFAULT_CONFIG.regexRules)
  emitPipelineStage(wordStr, 'overrides', nodesDiffer(syllabicNodes, renderNodes))

  const resolvedNodes = resolveDisplay(renderNodes)
  // „dessert” (coloana ṡ): AMBELE s au punct deasupra (deṡṡert). Motorul pune glifa ṡ doar pe
  // primul s; al doilea s e consumat de /r/ și rămâne simplu — îi punem glifa aici, în același
  // loc cu restul tratamentului special pentru „dessert”.
  let dessertOff = 0
  const displayNodes = wordStr.toLowerCase() === 'dessert'
    ? resolvedNodes.map(n => {
        const off = dessertOff
        dessertOff += (n.t ?? '').length
        if (off === 3 && n.t === 's' && !n.glyph) return { ...n, glyph: 'ṡ' }
        return n
      })
    : resolvedNodes
  emitPipelineStage(wordStr, 'resolveDisplay', nodesDiffer(renderNodes, resolvedNodes))

  // pulseRange normalizat la o listă de intervale
  const pulseRanges: [number, number][] = !pulseRange ? [] : Array.isArray(pulseRange[0]) ? pulseRange as [number, number][] : [pulseRange as [number, number]]
  // poziția (în litere) la care începe fiecare nod — pentru pulseRange
  let letterOff = 0
  const offsets = displayNodes.map(d => { const o = letterOff; letterOff += (d.t ?? '').length; return o })

  return (
    <span className="eic-word">
      {displayNodes.map((d0, i) => {
        if (!d0.t) return null

        // flatSimple: gradientul 70/30 al vocalelor simple devine culoare plată (prima culoare din gradient)
        const flatHex = flatSimple && d0.gradient && !d0.perLetterGradient && d0.gradientCss
          ? d0.gradientCss.match(/#[0-9A-Fa-f]{6}/)?.[0]
          : undefined
        const inPulse = pulseRanges.some(r => offsets[i] < r[1] && offsets[i] + d0.t.length > r[0])
        const d = inPulse && !pulseKeep
          ? { ...d0, gradient: false, gradientCss: undefined, perLetterGradient: false, color: '#333', underline: false, offglideColor: undefined }
          : flatHex ? { ...d0, gradient: false, gradientCss: undefined, color: flatHex } : d0

        // Verified against the print reference: /əʊ/'s tricolor cycles on
        // EACH letter independently (e.g. "oa" in croak — both o and a get
        // the full blue/yellow/red band set, not one gradient split across
        // both). Only split when there's more than one letter and no glyph
        // override is swapping in a different single character.
        const splitPerLetter = d.gradient && d.perLetterGradient && !d.glyph && d.t.length > 1

        // /ɔɪ/ off-glide: the diacritic letter ('ỷ'/'ỉ') is its own colour
        // (#CC0000 red) distinct from the rest of the node (#FF70B8 magenta
        // on 'o'). Split into two inner spans, same pattern as the gradient
        // per-letter split above — the outer span still carries the shared
        // underline decoration.
        const baseGlyphText = d.glyph ?? d.t
        const glyphText = zhDisplay ? baseGlyphText.replace(/s/gi, ch => ch === 'S' ? 'Š' : 'š') : baseGlyphText
        const splitOffglide = !!d.offglideColor && glyphText.length > 1
        const mainText     = splitOffglide ? glyphText.slice(0, -1) : glyphText
        const offglideText = splitOffglide ? glyphText.slice(-1) : ''

        const style: CSSProperties = d.gradient
          ? {
              background:           d.gradientCss ?? `linear-gradient(to right, ${DIPHTHONG_START}, ${DIPHTHONG_END})`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor:  'transparent',
              backgroundClip:       'text',
              color:                'transparent',
              // Only the vertical tricolor gradient needs the ink-window
              // remap (see TRICOLOR_BG_* above) — the horizontal diphthong/
              // simple-vowel gradients run left→right, so the font's extra
              // vertical padding never distorts them; leave those as a
              // plain full-box gradient.
              ...(d.perLetterGradient
                ? {
                    backgroundSize:     `100% ${TRICOLOR_BG_SIZE_Y}`,
                    backgroundPosition: `0% ${TRICOLOR_BG_POSITION_Y}`,
                    backgroundRepeat:   'no-repeat',
                  }
                : {}),
            }
          : { color: d.color }

        const isDessertEnding = wordStr.toLowerCase() === 'dessert' && offsets[i] + d.t.length > 4
        const outerStyle: CSSProperties = isDessertEnding ? {} : (splitPerLetter || splitOffglide)
          ? (d.underline
              ? { textDecoration: 'underline', textDecorationColor: d.underlineColor, textUnderlineOffset: '6px', textDecorationThickness: '2.5px' }
              : {})
          : style

        if (!isDessertEnding && !splitPerLetter && !splitOffglide && d.underline) {
          outerStyle.textDecoration          = 'underline'
          outerStyle.textDecorationColor     = d.underlineColor
          outerStyle.textUnderlineOffset     = '6px'
          outerStyle.textDecorationThickness = '2.5px'
        }

        // Read-with-EiC: la digrafe/diftongi (ay, ow, oo…) sare doar literele-țintă; fiecare literă țintă primește clasa eic-pulse-keep
        const liftOn = pulseLiftLetters && pulseKeep && inPulse && glyphText.length > 1 && glyphText.length === d.t.length
        const liftCls = (ci: number) => liftOn && pulseRanges.some(r => offsets[i] + ci >= r[0] && offsets[i] + ci < r[1]) ? 'eic-pulse-keep' : undefined

        const classes = [
          'eic-seg',
          d.syllabic   ? 'eic-syllabic'    : '',
          d.syllabicVR ? 'eic-syllabic-vr' : '',
          d.underline  ? 'eic-stressed'    : '',
          d.mute       ? 'eic-silent'      : '',
          inPulse      ? (pulseKeep ? (pulseLiftLetters && d.t.length > 1 ? '' : 'eic-pulse-keep') : 'eic-pulse') : '',
        ].filter(Boolean).join(' ')

        return (
          <span key={i} style={outerStyle} className={classes} title={d.sound || undefined}>
            {isDessertEnding
              ? [...glyphText].map((ch, ci) => {
                  const letterIndex = offsets[i] + ci
                  if (letterIndex < 4) return <span key={ci} style={d.gradient ? style : { color: d.color }}>{ringify(ch)}</span>
                  return <span key={ci} style={{ color: '#000000', ...(letterIndex === 4 ? { textDecoration: 'underline', textDecorationColor: '#000000', textUnderlineOffset: '6px', textDecorationThickness: '2.5px' } : {}) }}>{ch}</span>
                })
              : splitPerLetter
              ? [...glyphText].map((ch, ci) => <span key={ci} className={liftCls(ci)} style={style}>{ch}</span>)
              : splitOffglide
              ? (
                  liftOn
                    ? [...glyphText].map((ch, ci) => (
                        <span key={ci} className={liftCls(ci)} style={{ color: ci === glyphText.length - 1 ? d.offglideColor : d.color }}>{ch}</span>
                      ))
                    : (
                      <>
                        <span style={{ color: d.color }}>{mainText}</span>
                        <span style={{ color: d.offglideColor }}>{offglideText}</span>
                      </>
                    )
                )
              : pulseLiftLetters && pulseKeep && inPulse && glyphText.length > 1 && glyphText.length === d.t.length
              ? [...glyphText].map((ch, ci) => {
                  const letterTargeted = pulseRanges.some(r => offsets[i] + ci >= r[0] && offsets[i] + ci < r[1])
                  const letterColor = d.offglideColor && ci === glyphText.length - 1 ? d.offglideColor : d.color
                  return <span key={ci} className={letterTargeted ? 'eic-pulse-keep' : undefined} style={{ color: letterColor }}>{ringify(ch)}</span>
                })
            : blackD && /d/i.test(d.t)
              ? d.glyph
                ? <span style={{ color: '#000000', background: 'none', backgroundClip: 'unset', WebkitBackgroundClip: 'unset', WebkitTextFillColor: '#000000' }}>{ringify(d.glyph)}</span>
                : [...d.t].map((ch, ci) => /d/i.test(ch) ? <span key={ci} style={{ color: '#000000', background: 'none', backgroundClip: 'unset', WebkitBackgroundClip: 'unset', WebkitTextFillColor: '#000000' }}>{ch}</span> : <span key={ci} style={d.gradient ? style : undefined}>{ch}</span>)
              : ringify(glyphText)}
            {d.superscript && <sup className="eic-superscript">{d.superscript}</sup>}
          </span>
        )
      })}
    </span>
  )
}
