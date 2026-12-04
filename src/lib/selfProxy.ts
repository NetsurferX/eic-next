// Proxy same-origin pentru eic-self: pagina lui e servită de pe domeniul nostru sub /self și i se
// injectează puntea (public/eic-self-bridge.js). Astfel puntea merge FĂRĂ acces la repo-ul eic-self,
// pe orice dispozitiv, fără userscript/extensie. Contractul punții: docs/eic-self-bridge.md.

export const UPSTREAM = 'https://eic-self.vercel.app'
export const PREFIX = '/self'

// Rulează în iframe înaintea oricărui alt script: arată aplicației calea ei originală (/en),
// iar cererile/resursele cu cale absolută le trimite tot prin /self.
const BOOT = `(function(){var P='${PREFIX}',l=location;
function fx(u){return(typeof u==='string'&&u.charAt(0)==='/'&&u.charAt(1)!=='/'&&u.indexOf(P+'/')!==0&&u!==P)?P+u:u}
if(l.pathname.indexOf(P+'/')===0){history.replaceState(history.state,'',l.pathname.slice(P.length)+l.search+l.hash)}
var of=window.fetch;if(of){window.fetch=function(i,o){try{if(typeof i==='string')i=fx(i);else if(i&&i.url){var u=new URL(i.url);if(u.origin===l.origin&&u.pathname.indexOf(P+'/')!==0)i=new Request(l.origin+fx(u.pathname)+u.search,i)}}catch(e){}return of.call(this,i,o)}}
var xo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=fx(String(u));return xo.apply(this,arguments)};
var sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(n==='src'||n==='href'||n==='poster')v=fx(v);return sa.call(this,n,v)};
[HTMLMediaElement,HTMLImageElement,HTMLSourceElement].forEach(function(C){var d=Object.getOwnPropertyDescriptor(C.prototype,'src');if(d&&d.set){Object.defineProperty(C.prototype,'src',{configurable:true,enumerable:d.enumerable,get:d.get,set:function(v){d.set.call(this,fx(v))}})}});
var A=window.Audio;if(A){window.Audio=function(s){var a=new A();if(s!==undefined)a.src=s;return a};window.Audio.prototype=A.prototype}
})();`

const INJECT = `<script>${BOOT}</script><script src="/eic-self-bridge.js" defer></script>`

export function rewriteText(body: string, isHtml: boolean): string {
  let out = body
  if (isHtml) {
    out = out.replace(/(\s(?:src|href|action|poster)=["'])\/(?!\/|self\/)/gi, `$1${PREFIX}/`)
  }
  // Calea de bază a chunk-urilor Next (în HTML inline, în runtime-ul JS, în CSS, în payload RSC)
  out = out.replace(/(?<!self)\/_next\//g, `${PREFIX}/_next/`)
  if (isHtml) {
    out = /<head[^>]*>/i.test(out)
      ? out.replace(/<head[^>]*>/i, m => `${m}${INJECT}`)
      : `${INJECT}${out}`
  }
  return out
}

export function rewriteLocation(loc: string): string {
  const path = loc.startsWith(UPSTREAM) ? loc.slice(UPSTREAM.length) || '/' : loc
  return path.startsWith('/') && !path.startsWith('//') ? PREFIX + path : loc
}

export const TEXT_TYPES = /(text\/html|javascript|text\/css|text\/x-component|application\/json)/i
