/* Ascultător pentru eic-self: apasă butonul cerut de stratul nativ de pe Masa 2 (eic-next).
 * Se include O SINGURĂ DATĂ în eic-self:  <script src="https://<eic-next>/eic-self-bridge.js" defer></script>
 * Găsește butonul după SIMBOLUL lui (nu după poziție), deci merge oriunde ar fi pe ecran / tăiat din vedere. */
(function () {
  function norm(s) {
    return (s || '').normalize('NFC').replace(/[\u200B-\u200D\uFEFF\s]+/g, '')
  }
  // Textul unui buton fără /sunetul/ de la final (ex. "ƈ/s/" -> "ƈ")
  function symbolOf(el) {
    return norm(el.textContent).replace(/\/[^/]*\/$/, '')
  }
  function find(key) {
    var k = norm(key)
    var all = document.querySelectorAll('button, [role="button"]')
    var loose = null
    for (var i = 0; i < all.length; i++) {
      var sym = symbolOf(all[i])
      if (sym === k) return all[i]
      if (!loose && norm(all[i].getAttribute('aria-label')).indexOf(k) === 0) loose = all[i]
    }
    return loose
  }
  window.addEventListener('message', function (e) {
    var d = e.data
    if (e.source !== window.parent || !d || d.source !== 'eic-next' || d.type !== 'press') return
    var el = find(String(d.key))
    if (el) el.click()
    window.parent.postMessage({ source: 'eic-self', type: 'pressed', key: d.key, ok: !!el }, '*')
  })
  window.parent.postMessage({ source: 'eic-self', type: 'ready' }, '*')
})()
