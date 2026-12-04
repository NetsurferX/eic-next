// ==UserScript==
// @name         EiC bridge (eic-self)
// @namespace    eic-next
// @description  Aduce puntea eic-next ↔ eic-self în iframe-ul eic-self fără acces la repo-ul eic-self
// @match        https://eic-self.vercel.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==
/* Ascultător pentru eic-self: apasă butonul cerut de stratul nativ de pe Masa 2 (eic-next).
 * Se include O SINGURĂ DATĂ în eic-self:
 *   <script src="https://<domeniu-eic-next>/eic-self-bridge.js" defer></script>
 * Butonul se caută, în ordine:
 *   1) [data-eic-key="<id>"]  — recomandat: pune atributul pe butoanele din designul tău;
 *   2) după simbol (text exact, fără /sunetul/ de la final, fără spații și caractere invizibile).
 * Spațiul de text din eic-self se găsește, în ordine:
 *   1) [data-eic-text]  — recomandat: pune atributul pe caseta de text din designul tău;
 *   2) cea mai mare <textarea> / [contenteditable] / input text vizibilă din pagină.
 * Contractul complet: docs/eic-self-bridge.md din eic-next. */
(function () {
  if (window.parent === window) return           // nu suntem într-un iframe

  function norm(s) {
    return (s || '').normalize('NFC').replace(/[\u200B-\u200D\uFEFF\s]+/g, '')
  }
  // Textul unui buton fără /sunetul/ de la final (ex. "ƈ/s/" -> "ƈ")
  function symbolOf(el) {
    return norm(el.textContent).replace(/\/[^/]*\/$/, '')
  }
  function find(id, symbol) {
    if (id) {
      var byKey = document.querySelectorAll('[data-eic-key]')
      for (var i = 0; i < byKey.length; i++) {
        if (byKey[i].getAttribute('data-eic-key') === id) return byKey[i]
      }
    }
    var k = norm(symbol)
    if (!k) return null
    var all = document.querySelectorAll('button, [role="button"]')
    for (var j = 0; j < all.length; j++) {
      if (symbolOf(all[j]) === k) return all[j]
    }
    // a doua trecere, fără majuscule: „Edit mode” = „Edit Mode”, „Preview EiC” = „Preview EIC”
    var kl = k.toLowerCase()
    for (var m = 0; m < all.length; m++) {
      if (symbolOf(all[m]).toLowerCase() === kl) return all[m]
    }
    return null
  }

  // ---- Spațiul de text (sincronizat în ambele sensuri, indiferent unde e pe ecran) ----
  function findText() {
    var marked = document.querySelector('[data-eic-text]')
    if (marked) return marked
    var cands = document.querySelectorAll('textarea, [contenteditable=""], [contenteditable="true"], input[type="text"], input:not([type])')
    var best = null, bestArea = -1
    for (var i = 0; i < cands.length; i++) {
      var r = cands[i].getBoundingClientRect()
      var area = r.width * r.height * (cands[i].tagName === 'TEXTAREA' ? 2 : 1)
      if (area > bestArea) { best = cands[i]; bestArea = area }
    }
    return best
  }
  function readText(el) { return 'value' in el ? el.value : (el.innerText || '') }
  var applying = false
  function writeText(el, v) {
    if (readText(el) === v) return
    applying = true
    try {
      if ('value' in el) {
        // setter-ul nativ + eveniment „input”, ca să se prindă și React/Vue (câmpuri controlate)
        var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
      } else {
        el.textContent = v
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
    } finally { applying = false }
  }
  document.addEventListener('input', function (e) {
    if (applying) return
    var t = findText()
    if (t && (e.target === t || t.contains(e.target))) reply({ type: 'text', value: readText(t) })
  }, true)

  // Către cine răspundem: doar către pagina care ne-a încorporat (nu '*', unde se poate).
  var parentOrigin = '*'
  try {
    if (location.ancestorOrigins && location.ancestorOrigins.length) parentOrigin = location.ancestorOrigins[0]
    else if (document.referrer) parentOrigin = new URL(document.referrer).origin
  } catch (err) { /* rămâne '*' */ }

  function reply(msg) { window.parent.postMessage(Object.assign({ source: 'eic-self' }, msg), parentOrigin) }

  window.addEventListener('message', function (e) {
    var d = e.data
    if (e.source !== window.parent || !d || d.source !== 'eic-next') return
    if (parentOrigin !== '*' && e.origin !== parentOrigin) return
    if (d.type === 'hello') { reply({ type: 'ready' }); return }
    if (d.type === 'text-get') {
      var tg = findText()
      reply({ type: 'text', value: tg ? readText(tg) : '', found: !!tg })
      return
    }
    if (d.type === 'text-set') {
      var ts = findText()
      if (ts) writeText(ts, String(d.value == null ? '' : d.value))
      reply({ type: 'text-set-done', ok: !!ts })
      return
    }
    if (d.type === 'press') {
      var el = find(d.id == null ? '' : String(d.id), d.symbol == null ? '' : String(d.symbol))
      if (el) el.click()
      reply({ type: 'pressed', reqId: d.reqId, ok: !!el })
    }
  })

  reply({ type: 'ready' })
})()
