// M5: eic-self rulează ASCUNS ca motor (same-origin prin /self), iar designul M3 afișează rezultatul lui.
// 1) discoverOutput: găsește singur zona unde eic-self desenează textul colorat (după ce se schimbă în DOM
//    când îi trimitem text), fără să știm nimic despre structura lui.
// 2) mirrorInto: copiază zona în al doilea iframe (cu stilurile lui eic-self), deci culorile/stilurile rămân exacte.

const INPUT_SEL = 'textarea, input, [contenteditable=""], [contenteditable="true"]'

function elOf(n: Node | null): Element | null {
  if (!n) return null
  return n.nodeType === 1 ? (n as Element) : n.parentElement
}

/** Pornește un observator, rulează `trigger` (care schimbă ceva în eic-self) și întoarce elementul-container al schimbării. */
export function discoverOutput(doc: Document, trigger: () => unknown, ms = 1500): Promise<HTMLElement | null> {
  return new Promise(resolve => {
    const hits = new Map<Element, number>()
    const mo = new MutationObserver(list => {
      for (const m of list) {
        const el = elOf(m.target)
        if (!el || el.closest(INPUT_SEL)) continue
        hits.set(el, (hits.get(el) ?? 0) + m.addedNodes.length + m.removedNodes.length + 1)
      }
    })
    mo.observe(doc.body, { childList: true, subtree: true, characterData: true })
    void trigger()
    setTimeout(() => { mo.disconnect(); resolve(pick(doc, hits)) }, ms)
  })
}

function pick(doc: Document, hits: Map<Element, number>): HTMLElement | null {
  if (!hits.size) return null
  let total = 0
  let best: Element | null = null
  let bestN = -1
  hits.forEach((n, el) => { total += n; if (n > bestN) { best = el; bestN = n } })
  const weight = (root: Element) => {
    let w = 0
    hits.forEach((n, el) => { if (root.contains(el)) w += n })
    return w
  }
  let el = best as Element | null
  while (el) {
    const p: Element | null = el.parentElement
    if (!p || p === doc.body || p === doc.documentElement) break
    if (p.querySelector('textarea, input, button')) break
    if (weight(p) >= 0.9 * total) el = p
    else break
  }
  return el as HTMLElement | null
}

function copyAttrs(from: Element, to: Element) {
  for (const a of Array.from(to.attributes)) to.removeAttribute(a.name)
  for (const a of Array.from(from.attributes)) {
    if (a.name === 'id' || a.name.startsWith('on')) continue
    try { to.setAttribute(a.name, a.value) } catch { /* atribut invalid */ }
  }
}

const NEUTRAL = 'height:auto;min-height:0;max-height:none;width:auto;max-width:none;margin:0;padding:0;border:0;background:transparent;box-shadow:none;transform:none;position:static;overflow:visible;'

function headSig(sdoc: Document): string {
  const parts: string[] = []
  sdoc.head.querySelectorAll('link[rel~="stylesheet"], style').forEach(n => {
    parts.push(n.tagName === 'LINK' ? (n as HTMLLinkElement).href : `s${n.textContent?.length ?? 0}`)
  })
  return parts.join('|')
}

export interface HostLook { fontSize: string; lineHeight: string; fontFamily: string; letterSpacing: string; fontWeight: string }

/** Pune în `mdoc` o copie a lui `src` (cu lanțul de părinți, ca regulile CSS descendente să se aplice). Întoarce înălțimea conținutului. */
export function mirrorInto(mdoc: Document, src: HTMLElement, look: HostLook): number {
  const sdoc = src.ownerDocument

  const sig = headSig(sdoc)
  if (mdoc.head.getAttribute('data-sig') !== sig) {
    mdoc.head.replaceChildren()
    sdoc.head.querySelectorAll('link[rel~="stylesheet"], style').forEach(n => {
      const c = mdoc.importNode(n, true) as HTMLElement
      if (n.tagName === 'LINK') c.setAttribute('href', (n as HTMLLinkElement).href)
      mdoc.head.appendChild(c)
    })
    const base = mdoc.createElement('style')
    base.textContent = 'html,body{margin:0!important;padding:0!important;background:transparent!important;overflow:hidden!important;height:auto!important;min-height:0!important}'
    mdoc.head.appendChild(base)
    mdoc.head.setAttribute('data-sig', sig)
  }

  copyAttrs(sdoc.documentElement, mdoc.documentElement)
  copyAttrs(sdoc.body, mdoc.body)

  mdoc.body.replaceChildren()
  const chain: Element[] = []
  for (let n = src.parentElement; n && n !== sdoc.body && n !== sdoc.documentElement; n = n.parentElement) chain.unshift(n)
  let parent: Element = mdoc.body
  for (const n of chain) {
    const c = mdoc.createElement(n.tagName)
    copyAttrs(n, c)
    c.setAttribute('style', NEUTRAL)
    parent.appendChild(c)
    parent = c
  }
  const clone = mdoc.importNode(src, true) as HTMLElement
  clone.querySelectorAll('textarea, input, button').forEach(e => e.remove())
  const st = `${clone.getAttribute('style') ?? ''};${NEUTRAL}display:block;white-space:pre-wrap;word-break:break-word;text-align:justify;` +
    `font-size:${look.fontSize};line-height:${look.lineHeight};font-family:${look.fontFamily};letter-spacing:${look.letterSpacing};font-weight:${look.fontWeight};`
  clone.setAttribute('style', st)
  parent.appendChild(clone)
  return Math.ceil(mdoc.documentElement.scrollHeight)
}

// ── Găsire precisă după conținut ──────────────────────────────────────────────────────────────
function normText(s: string | null | undefined): string {
  return (s ?? '').normalize('NFC').replace(/[\u200B-\u200D\uFEFF\s]+/g, '')
}

function isHidden(el: Element): boolean {
  const w = el.ownerDocument.defaultView
  if (!w) return false
  for (let n: Element | null = el; n; n = n.parentElement) {
    if (n.hasAttribute('hidden')) return true
    const cs = w.getComputedStyle(n)
    if (cs.display === 'none' || cs.visibility === 'hidden') return true
  }
  return false
}

/** Elementul cel mai de sus al cărui text e EXACT `probe` (cifre, nemodificate de EiC), în afara câmpurilor de text.
 *  Fiind „cel mai de sus care are doar textul probă”, nu include casete vecine, etichete sau butoane. */
export function findByText(doc: Document, probe: string): HTMLElement | null {
  const target = normText(probe)
  if (!target) return null
  const cands: HTMLElement[] = []
  doc.body.querySelectorAll<HTMLElement>('*').forEach(el => {
    if (el.closest(INPUT_SEL) || el.querySelector(INPUT_SEL)) return   // nici câmpurile de text, nici casetele care le conțin
    if (normText(el.textContent) !== target) return
    if (isHidden(el)) return
    cands.push(el)
  })
  const tops = cands.filter(c => !cands.some(o => o !== c && o.contains(c)))
  if (!tops.length) return null
  let best = tops[0]
  let bestA = -1
  for (const c of tops) {
    const r = c.getBoundingClientRect()
    const a = r.width * r.height
    if (a > bestA) { best = c; bestA = a }
  }
  return best
}

export function textLen(s: string | null | undefined): number {
  return normText(s).length
}
