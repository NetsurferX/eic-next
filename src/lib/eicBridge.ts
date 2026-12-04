// Punte între stratul nativ de pe Masa 2 și butoanele din iframe-ul eic-self.
// Iframe-ul e pe alt domeniu, deci nu îi putem atinge DOM-ul direct: trimitem un mesaj
// cu IDENTITATEA butonului (simbolul EiC), nu cu poziția lui. Scriptul public/eic-self-bridge.js
// (încărcat în eic-self) găsește butonul cu același simbol și îl apasă, oriunde ar fi pe ecran.

export const EIC_SELF_ORIGIN = 'https://eic-self.vercel.app'

export function pressInSelf(frame: HTMLIFrameElement | null, key: string): void {
  try {
    frame?.contentWindow?.postMessage({ source: 'eic-next', type: 'press', key }, EIC_SELF_ORIGIN)
  } catch {
    /* iframe încă neîncărcat — ignorăm */
  }
}
