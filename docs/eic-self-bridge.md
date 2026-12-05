# Puntea eic-next ↔ eic-self

Masa 1 (eic-next) arată paletele native de vocale/consoane deasupra iframe-ului eic-self.
Când apeși un simbol în paleta nativă, eic-next îi spune iframe-ului să apese butonul lui.

## Ce trebuie făcut în eic-self (o singură dată)

1. În layout / `<head>`:
   ```html
   <script src="https://<domeniu-eic-next>/eic-self-bridge.js" defer></script>
   ```
2. Pe fiecare buton din designul tău, atributul `data-eic-key` cu **id-ul** de mai jos:
   ```html
   <button data-eic-key="schwa">ə</button>
   ```
   Fără atribut, scriptul caută butonul după simbol (text exact), dar simbolurile s-au tot schimbat
   (th→tɦ, v→ᵮ, z→ṡ…), deci id-ul e varianta sigură.

## Fără acces la eic-self (doar pentru testare pe calculator)

Instalezi extensia Tampermonkey (sau Violentmonkey) și adaugi `public/eic-self-bridge.user.js`
(conține același cod). Se rulează în orice pagină eic-self.vercel.app, inclusiv în iframe, doar în
browserul tău. Nu merge pe iPhone/Safari fără extensie și nu ajunge la alți utilizatori.
Fișierul se regenerează din `eic-self-bridge.js` (antet userscript + codul) când se schimbă puntea.

Cât timp scriptul nu e în eic-self, puntea e inertă și paletele native cântă singure.
Cât e activă și butonul e găsit, sunetul vine din eic-self; paleta nativă rămâne mută.
Forțare sunet nativ: `/masa/1?sound=native`.

## Spațiul de text

Textul din caseta nativă și textul din eic-self se oglindesc în ambele sensuri, indiferent unde e caseta pe ecran.
În eic-self, caseta se găsește după `data-eic-text` (recomandat: `<textarea data-eic-text>`); fără atribut se ia cea mai mare
`textarea` / `contenteditable` / `input text` din pagină. Scrierea folosește setter-ul nativ + eveniment `input`, deci merge și cu
câmpuri controlate (React). În eic-next: `const { text, setText } = useEicBridge(frameRef)` — leagă `text`/`setText` la orice câmp
din designul tău. Test rapid: `/masa/1?text=1` (casetă de jos).

## Id-uri

Vocale: `a e i o u schwa ae ou au ai ju w ei wa uw iy`
Consoane: `c-hook d-hat v-tilde g-caron gh-ph schwa-plus dot-z zh sh ch dh th x-ring`

## Mesaje (postMessage)

| sens | mesaj |
|---|---|
| eic-next → eic-self | `{source:'eic-next', type:'hello'}` |
| eic-next → eic-self | `{source:'eic-next', type:'press', id, symbol, reqId}` |
| eic-self → eic-next | `{source:'eic-self', type:'ready'}` |
| eic-self → eic-next | `{source:'eic-self', type:'pressed', reqId, ok}` |
| eic-next → eic-self | `{source:'eic-next', type:'text-get'}` / `{type:'text-set', value}` |
| eic-self → eic-next | `{source:'eic-self', type:'text', value}` (la fiecare modificare) |

Dacă `ok` lipsește sau răspunsul nu vine în 600 ms, eic-next cântă sunetul nativ.

## Fără acces la eic-self — proxy `/self` (implicit pe Masa 1)

`src/app/self/[[...path]]/route.ts` + `src/lib/selfProxy.ts` servesc eic-self de pe domeniul eic-next, sub `/self`,
și injectează `public/eic-self-bridge.js` în pagina lui. Nu e nevoie de acces la repo-ul eic-self, de userscript
sau de extensie; merge pe orice dispozitiv. Masa 1 încarcă `/self/en` în iframe, deci `eicBridge.ts` vorbește
cu iframe-ul pe același domeniu (originea se ia din `src`). Pagina își vede calea originală (`/en`), iar
`fetch`/XHR/audio/imagini cu cale absolută sunt trimise automat prin `/self`.
`/masa/1?direct=1` → iframe direct către eic-self.vercel.app (fără proxy, fără punte).
