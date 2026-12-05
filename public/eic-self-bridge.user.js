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

  // ---- EC Words: layer deasupra butonului „Edit Mode" ----
  // Apăsat, acoperă suprafața de text cu o copie în care cuvintele sunt ascunse. Un cuvânt apare doar după
  // dublu-clic / dublă atingere pe el; cele atinse de 2 ori rămân vizibile (acumulare). Nu modifică textul.
  ;(function ecWords() {
    var on = false, revealed = {}, lastText = null, lastTap = { k: '', t: 0 }
    var btn = document.createElement('button')
    btn.type = 'button'; btn.textContent = 'EC Words'; btn.setAttribute('data-ec-words', 'btn')
    var ov = document.createElement('div')
    ov.setAttribute('data-ec-words', 'overlay')
    function st(el, o) { for (var k in o) el.style[k] = o[k] }
    st(btn, { position: 'absolute', zIndex: 2147483000, display: 'none', margin: 0, cursor: 'pointer', font: '600 14px/1 system-ui, sans-serif', border: '2px solid #000', borderRadius: '10px', background: '#fff', color: '#000', padding: '0 12px' })
    st(ov, { position: 'absolute', zIndex: 2147482000, display: 'none', overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', userSelect: 'none', webkitUserSelect: 'none', touchAction: 'manipulation', boxSizing: 'border-box' })
    function paintBtn() { btn.style.background = on ? '#000' : '#fff'; btn.style.color = on ? '#fff' : '#000'; btn.setAttribute('aria-pressed', on ? 'true' : 'false') }
    function box(el) { var r = el.getBoundingClientRect(); return { left: r.left + window.scrollX, top: r.top + window.scrollY, width: r.width, height: r.height } }
    function render(text) {
      lastText = text
      var live = {}, parts = text.split(/(\s+)/)
      ov.textContent = ''
      for (var i = 0; i < parts.length; i++) {
        var w = parts[i]
        if (!w) continue
        if (/^\s+$/.test(w)) { ov.appendChild(document.createTextNode(w)); continue }
        var key = i + ':' + w
        var sp = document.createElement('span')
        sp.textContent = w; sp.setAttribute('data-k', key)
        if (revealed[key]) live[key] = 1
        paintWord(sp, !!revealed[key])
        ov.appendChild(sp)
      }
      revealed = live      // cuvintele care nu mai există în text se uită
    }
    function paintWord(sp, shown) {
      sp.style.color = shown ? '#000' : 'transparent'
      sp.style.background = shown ? 'transparent' : 'rgba(0,0,0,.07)'
      sp.style.borderRadius = '3px'
    }
    ov.addEventListener('pointerup', function (e) {
      var sp = e.target && e.target.closest ? e.target.closest('[data-k]') : null
      if (!sp) return
      var k = sp.getAttribute('data-k'), now = Date.now()
      if (lastTap.k === k && now - lastTap.t < 400) {
        revealed[k] = 1; paintWord(sp, true); lastTap = { k: '', t: 0 }
      } else lastTap = { k: k, t: now }
    })
    btn.addEventListener('click', function (e) { e.preventDefault(); on = !on; paintBtn(); tick() })
    function tick() {
      if (!document.body) return
      if (!btn.parentNode) { document.body.appendChild(btn); document.body.appendChild(ov); paintBtn() }
      var edit = find('', 'Edit Mode')
      var ta = findText()
      if (!edit) { btn.style.display = 'none'; ov.style.display = 'none'; return }
      var eb = box(edit), h = Math.max(32, Math.min(eb.height, 48))
      st(btn, { display: 'block', left: eb.left + 'px', top: (eb.top - h - 8) + 'px', width: eb.width + 'px', height: h + 'px' })
      if (!on || !ta) { ov.style.display = 'none'; return }
      var tb = box(ta)
      if (tb.width < 20 || tb.height < 20) { ov.style.display = 'none'; return }   // caseta nu e vizibilă (alt mod)
      var cs = window.getComputedStyle(ta)
      var bg = cs.backgroundColor; if (!bg || bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg)) bg = '#fff'
      st(ov, { display: 'block', left: tb.left + 'px', top: tb.top + 'px', width: tb.width + 'px', height: tb.height + 'px', background: bg,
        font: cs.font, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight, padding: cs.padding, borderRadius: cs.borderRadius,
        border: cs.borderTopWidth + ' solid transparent' })
      var t = readText(ta)
      if (t !== lastText) render(t)
      ov.scrollTop = ta.scrollTop
    }
    setInterval(tick, 250)
    window.addEventListener('resize', tick)
    window.addEventListener('scroll', tick, true)
  })()

  reply({ type: 'ready' })
})()
