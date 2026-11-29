'use client'
import { useState, useCallback, useRef } from 'react'
import type { RenderNode } from './renderNode'
import { COLOR_SILENT, COLOR_CONSONANT } from './renderNode'
import { SOUND_COLORS } from './rules/colors'

export interface TextToken {
  raw:          string
  key:          string
  isWord:       boolean
  isWhitespace: boolean
  isPunct:      boolean
  nodes:        RenderNode[] | null
}

export interface Stats {
  wordCount:    number
  knownCount:   number
  topColor:     string
  topLabel:     string
  topCount:     number
  distribution: { color: string; count: number }[]
  distSummary:  string
  difficulty:   string
  diffLabel:    string
}

const DEBOUNCE_MS = 350
const nodeCache = new Map<string, RenderNode[]>()

function tokenize(text: string): Omit<TextToken, 'nodes'>[] {
  const tokens: Omit<TextToken, 'nodes'>[] = []
  let i = 0, seq = 0
  while (i < text.length) {
    const c = text[i]
    if (/[a-zA-Z]/.test(c)) {
      const start = i
      while (i < text.length && /[a-zA-Z'-]/.test(text[i])) i++
      const raw = text.slice(start, i)
      tokens.push({ raw, key: `w-${raw.toLowerCase()}-${seq++}`, isWord: true, isWhitespace: false, isPunct: false })
    } else if (/\s/.test(c)) {
      const start = i
      while (i < text.length && /\s/.test(text[i])) i++
      tokens.push({ raw: text.slice(start, i), key: `ws-${seq++}`, isWord: false, isWhitespace: true, isPunct: false })
    } else {
      const start = i
      while (i < text.length && !/[a-zA-Z\s]/.test(text[i])) i++
      tokens.push({ raw: text.slice(start, i), key: `p-${seq++}`, isWord: false, isWhitespace: false, isPunct: true })
    }
  }
  return tokens
}

// hex → etichetă, din colors.ts (sursa unică). Când două sunete au aceeași culoare (ex. i/ɪ și j), câștigă primul din tabel.
const LABEL_BY_COLOR: Record<string, string> = (() => {
  const m: Record<string, string> = {}
  for (const s of SOUND_COLORS) {
    const key = s.hex.toUpperCase()
    if (!m[key]) m[key] = s.label.replace(/\s*\/\s*/g, '/').replace(/\s+—.*$/, '')
  }
  return m
})()

function colorToLabel(c: string): string {
  return LABEL_BY_COLOR[c.toUpperCase()] ?? c
}

function computeStats(tokens: TextToken[]): Stats {
  const wordTokens = tokens.filter(t => t.isWord)
  const wordCount  = wordTokens.length
  const knownCount = wordTokens.filter(t => t.nodes !== null).length

  if (wordCount === 0) return {
    wordCount: 0, knownCount: 0, topColor: '', topLabel: '—',
    topCount: 0, distribution: [], distSummary: '', difficulty: '—', diffLabel: 'type something'
  }

  const allNodes = wordTokens
    .flatMap(t => t.nodes ?? [])
    .filter(n => n.c !== COLOR_SILENT && n.c !== COLOR_CONSONANT && n.t.length > 0)

  const groups = new Map<string, number>()
  for (const n of allNodes)
    groups.set(n.c, (groups.get(n.c) ?? 0) + n.t.length)

  const distribution = [...groups.entries()]
    .map(([color, count]) => ({ color, count }))
    .sort((a, b) => b.count - a.count)

  const total = distribution.reduce((s, d) => s + d.count, 0)
  const top   = distribution[0]

  const distSummary = distribution.slice(0, 2)
    .map(d => `${Math.round(d.count * 100 / total)}% ${colorToLabel(d.color)}`)
    .join(' · ')

  const avgLen = wordCount > 0
    ? wordTokens.reduce((s, t) => s + t.raw.length, 0) / wordCount : 0

  const [difficulty, diffLabel] =
    avgLen < 4 ? ['A1','beginner'] :
    avgLen < 5 ? ['A2','elementary'] :
    avgLen < 6 ? ['B1','intermediate'] :
    avgLen < 7 ? ['B2','upper intermediate'] :
                 ['C1+','advanced']

  return {
    wordCount, knownCount,
    topColor: top?.color ?? '',
    topLabel: top ? colorToLabel(top.color) : '—',
    topCount: top?.count ?? 0,
    distribution, distSummary, difficulty, diffLabel,
  }
}

// Restore original casing from user input onto pipeline nodes.
// Pipeline returns lowercase graphemes — we match them back to the
// original word character by character to preserve capitals.
function restoreCasing(nodes: RenderNode[], originalWord: string): RenderNode[] {
  let pos = 0
  return nodes.map(n => {
    if (!n.t) return n
    const original = originalWord.slice(pos, pos + n.t.length)
    pos += n.t.length
    return original ? { ...n, t: original } : n
  })
}

export function useColorizer() {
  const [tokens, setTokens]       = useState<TextToken[]>([])
  const [stats, setStats]         = useState<Stats | null>(null)
  const [inputText, setInputText] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const processText = useCallback(async (text: string) => {
    if (!text.trim()) { setTokens([]); setStats(null); return }

    const raw = tokenize(text)

    const unresolved = raw
      .filter(t => t.isWord && !nodeCache.has(t.raw.toLowerCase()))
      .map(t => t.raw.toLowerCase())
      .filter((w, i, a) => a.indexOf(w) === i)

    if (unresolved.length > 0) {
      try {
        const res  = await fetch('/api/words', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ words: unresolved }),
        })
        const data = await res.json() as { results?: Record<string, RenderNode[]> }
        if (data.results) {
          for (const [word, nodes] of Object.entries(data.results))
            nodeCache.set(word, nodes)
        }
      } catch (e) { console.error('Fetch error:', e) }
    }

    const updated: TextToken[] = raw.map(t => {
      const cached = t.isWord ? (nodeCache.get(t.raw.toLowerCase()) ?? null) : null
      return {
        ...t,
        // Restore original casing (e.g. Christ → C preserved)
        nodes: cached ? restoreCasing(cached, t.raw) : null
      }
    })

    setTokens(updated)
    setStats(computeStats(updated))
  }, [])

  const onInput = useCallback((text: string) => {
    setInputText(text)

    const raw = tokenize(text)
    const fast: TextToken[] = raw.map(t => {
      const cached = t.isWord ? (nodeCache.get(t.raw.toLowerCase()) ?? null) : null
      return {
        ...t,
        nodes: cached ? restoreCasing(cached, t.raw) : null
      }
    })
    setTokens(fast)

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => processText(text), DEBOUNCE_MS)
  }, [processText])

  return { tokens, stats, inputText, onInput, setInputText }
}
