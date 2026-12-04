// Export al textului de la masa de lucru: Word (.docx, text colorat editabil) și PDF (aspect identic cu masa).
// Bibliotecile sunt încărcate dinamic (doar la apăsarea butonului), ca să nu îngreuneze pagina.
import type { TextToken } from './useColorizer'
import type { RenderNode } from './renderNode'
import { DEFAULT_CONFIG, applyRegexOverrides } from './ruleConfig'
import {
  resolveDisplay, DIPHTHONG_START,
  applySyllabicConsonantDetection, applySyllabicRDetection,
} from './engine'

export type ExportMode = 'eic' | 'ipa'

// IPA: sunetele nodurilor (s = forma de afișare), ca în masă
export function ipaOf(nodes: RenderNode[]): string {
  return '/' + nodes.map(n => n.s ?? '').join('') + '/'
}

function stamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

// ── Culori ───────────────────────────────────────────────────────────────────
function hex6(c: string | undefined, fallback = '000000'): string {
  if (!c) return fallback
  const m = c.trim().match(/^#?([0-9a-f]{6})$/i)
  if (m) return m[1].toUpperCase()
  const s = c.trim().match(/^#?([0-9a-f]{3})$/i)
  if (s) return s[1].split('').map(x => x + x).join('').toUpperCase()
  return fallback
}

function firstHex(css: string | undefined): string | undefined {
  return css?.match(/#[0-9A-Fa-f]{6}/)?.[0]
}

// ── Word (.docx) ─────────────────────────────────────────────────────────────
export async function exportDocx(tokens: TextToken[], mode: ExportMode, filename?: string): Promise<void> {
  const { Document, Packer, Paragraph, TextRun, UnderlineType, BorderStyle, AlignmentType } = await import('docx')

  const FONT = 'Arial'
  const SIZE = 30 // jumătăți de punct → 15pt

  type Run = InstanceType<typeof TextRun>
  const paragraphs: InstanceType<typeof Paragraph>[] = []
  let runs: Run[] = []

  const run = (text: string, o: {
    color?: string; underline?: string; box?: string; sup?: boolean; italics?: boolean
  } = {}) => {
    if (!text) return
    runs.push(new TextRun({
      text,
      font: FONT,
      size: o.sup ? SIZE : SIZE,
      color: o.color ?? '111111',
      superScript: o.sup || undefined,
      italics: o.italics || undefined,
      underline: o.underline ? { type: UnderlineType.SINGLE, color: o.underline } : undefined,
      border: o.box ? { style: BorderStyle.SINGLE, size: 4, space: 0, color: o.box } : undefined,
    }))
  }
  const endParagraph = () => {
    paragraphs.push(new Paragraph({
      children: runs,
      spacing: { line: 440, after: 120 },
      alignment: AlignmentType.JUSTIFIED,
    }))
    runs = []
  }

  for (const tok of tokens) {
    if (tok.isWhitespace) {
      const parts = tok.raw.split('\n')
      parts.forEach((part, i) => {
        if (i > 0) endParagraph()
        run(part.replace(/\r/g, ''))
      })
      continue
    }
    if (tok.isPunct) { run(tok.raw, { color: '111111' }); continue }
    if (!tok.nodes) { run(tok.raw, { color: '333333' }); continue }
    if (mode === 'ipa') { run(ipaOf(tok.nodes), { color: '1F2937' }); continue }

    // Aceleași etape ca în WordRenderer (fără urmărirea de debug)
    const a = applySyllabicConsonantDetection(tok.nodes)
    const b = applySyllabicRDetection(a)
    const c = applyRegexOverrides(tok.raw, b, DEFAULT_CONFIG.regexRules)
    let off = 0
    const isDessert = tok.raw.toLowerCase() === 'dessert'
    const display = resolveDisplay(c).map(n => {
      const o = off
      off += (n.t ?? '').length
      return isDessert && o === 3 && n.t === 's' && !n.glyph ? { ...n, glyph: 'ṡ' } : n
    })

    for (const d of display) {
      if (!d.t) continue
      const text = d.glyph ?? d.t
      const base = d.gradient ? hex6(firstHex(d.gradientCss) ?? DIPHTHONG_START) : hex6(d.color)
      const color = d.syllabicVR ? '000000' : base
      const underline = d.underline ? hex6(d.underlineColor, base) : undefined
      const box = d.syllabic ? '000000' : d.syllabicVR ? '71717A' : undefined
      if (d.offglideColor && text.length > 1) {
        run(text.slice(0, -1), { color, underline, box })
        run(text.slice(-1), { color: hex6(d.offglideColor), underline, box })
      } else {
        run(text, { color, underline, box })
      }
      if (d.superscript) run(d.superscript, { color, sup: true })
    }
  }
  if (runs.length || paragraphs.length === 0) endParagraph()

  const doc = new Document({
    creator: 'English in Colours',
    title: 'Text EiC',
    description: 'Text colorat cu sistemul English in Colours',
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      children: paragraphs,
    }],
  })
  const blob = await Packer.toBlob(doc)
  saveBlob(blob, filename ?? `eic-text-${stamp()}.docx`)
}

// ── PDF ──────────────────────────────────────────────────────────────────────
// `inner` = conținutul randat (cuvinte EiC) la lățimea PAGE_PX; `holder` = fereastra cu overflow:hidden
// în care îl glisăm, pagină cu pagină. Fiecare pagină se fotografiază separat (limitele canvas-ului
// de pe telefoane nu permit o singură imagine foarte înaltă), iar tăieturile se fac între rânduri.
export const PDF_PAGE_PX = 720

export async function exportPdf(holder: HTMLElement, inner: HTMLElement, filename?: string): Promise<void> {
  const [{ jsPDF }, { toPng }] = await Promise.all([import('jspdf'), import('html-to-image')])

  try { await (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready } catch {}

  // A4, margini 15 mm → 180 mm lățime utilă = PDF_PAGE_PX pixeli; 1 px = 0,25 mm
  const MM_PER_PX = 180 / PDF_PAGE_PX
  const PAGE_H_PX = Math.floor(262 / MM_PER_PX)
  const totalH = Math.ceil(inner.scrollHeight)

  // Rândurile: grupăm elementele după centrul vertical, apoi tăiem la mijlocul spațiului dintre rânduri
  const base = inner.getBoundingClientRect().top
  const boxes: { top: number; bottom: number }[] = []
  inner.querySelectorAll<HTMLElement>(':scope > span, :scope > br').forEach(el => {
    for (const r of Array.from(el.getClientRects())) {
      if (r.height > 0) boxes.push({ top: r.top - base, bottom: r.bottom - base })
    }
  })
  boxes.sort((a, b) => (a.top + a.bottom) - (b.top + b.bottom))
  const lines: { top: number; bottom: number }[] = []
  for (const b of boxes) {
    const last = lines[lines.length - 1]
    const mid = (b.top + b.bottom) / 2
    if (last && mid < last.bottom + 2 && mid > last.top - 2) {
      last.top = Math.min(last.top, b.top); last.bottom = Math.max(last.bottom, b.bottom)
    } else lines.push({ ...b })
  }
  const cuts: number[] = []
  for (let i = 0; i < lines.length - 1; i++) cuts.push((lines[i].bottom + lines[i + 1].top) / 2)

  const pages: [number, number][] = []
  let start = 0
  while (start < totalH - 1) {
    const limit = start + PAGE_H_PX
    let end = limit
    if (limit >= totalH) end = totalH
    else {
      const ok = cuts.filter(c => c > start + 40 && c <= limit)
      if (ok.length) end = ok[ok.length - 1]
    }
    pages.push([start, end])
    start = end
  }
  if (pages.length === 0) pages.push([0, Math.max(totalH, 40)])

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  pdf.setProperties({ title: 'Text EiC', creator: 'English in Colours' })
  const ratio = Math.min(3, Math.max(2, (window.devicePixelRatio || 2)))

  for (let i = 0; i < pages.length; i++) {
    const [a, b] = pages[i]
    holder.style.height = `${Math.ceil(b - a)}px`
    inner.style.top = `${-a}px`
    // un cadru ca layout-ul să se așeze
    await new Promise<void>(r => requestAnimationFrame(() => r()))
    const png = await toPng(holder, {
      pixelRatio: ratio,
      backgroundColor: '#ffffff',
      width: PDF_PAGE_PX,
      height: Math.ceil(b - a),
      cacheBust: false,
    })
    if (i > 0) pdf.addPage()
    pdf.addImage(png, 'PNG', 15, 15, 180, (b - a) * MM_PER_PX, undefined, 'FAST')
    pdf.setFontSize(9)
    pdf.setTextColor(150)
    pdf.text(`${i + 1} / ${pages.length}`, 105, 288, { align: 'center' })
  }
  saveBlob(pdf.output('blob'), filename ?? `eic-text-${stamp()}.pdf`)
}
