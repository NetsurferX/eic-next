'use client'

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { speakWord, type Accent } from '@/lib/speak'
import type { Lesson } from '@/lib/levels'
// Actualizare (2026-10-02): jocul montat e varianta cu pești. Revenire la baloane =
// import { BuleleVulpiiGame } from './BuleleVulpiiGame' + <BuleleVulpiiGame> mai jos.
import { BulelePestilorGame, Aquarium, AquariumFish, aquariumLessons, type BulelePestilorLevel, type BulelePestilorResult } from './BulelePestilorGame'
import { FoxFlight, type FlightOrigin } from './FoxFlight'
import WordRenderer from '@/components/WordRenderer'
import { processIpa } from '@/lib/engine'
import { challengeAfter, type ChallengeDef } from './challenges'
import { challengeSay } from '@/lib/symbolDisplay'
import { ringify } from '@/components/SymbolText'

// ─────────────────────────────────────────────────────────────────────────
// Overlay full-screen deschis din /learn imediat după ce o coloană e
// completată — înlănțuie cele 2 sub-niveluri ale jocului (literă → cuvânt)
// dacă primul e trecut, și lasă un "Sari peste" dacă copilul e blocat sub
// pragul de 80%, ca să nu rămână agățat aici la nesfârșit.
//
// Vizual, refolosește rețeta lui .level-overlay din globals.css (fundal
// întunecat + blur, aceleași @keyframes de intrare) prin clasele noi
// .bulele-overlay* — nu mai e un modal cu stiluri proprii, izolate. ──
//
// Actualizare (2026-09-24): `onExit` din joc (butonul „Ieși" + confirmare)
// închide overlay-ul exact ca „Sari peste" (onDone) — coloana e oricum deja
// completată, deci ieșirea nu pierde progres. Cât timp overlay-ul e montat,
// dock-ul FoxHelper (position: fixed, z-index 70 — deasupra overlay-ului) e
// ascuns, ca pe ecran să fie o singură vulpe: cea din joc. ──
// Actualizare (2026-09-25): trecerea nivel 1 → nivel 2, ȘI continuarea
// lecției după nivelul 2 (sau sub prag), nu mai cer apăsare — o numărătoare
// inversă 5→1 pornește automat pasul următor; „Sari peste" rămâne un buton,
// pentru cazul sub prag, ca să nu aștepți numărătoarea dacă nu vrei.
// ─────────────────────────────────────────────────────────────────────────

// ── Lansarea jocului, la relanti (~3 s): un buton rotund apare în centru și e „apăsat" → jocul crește din el
//    (CSS `.is-launching`) → vulpea se ghemuiește la medalion, sare, se dă peste cap și aterizează în joc.
//    Primul pește pornește abia după aterizare. Cu „reduce motion": jocul se deschide direct. ──
const LAUNCH_MS = 3000          // durata totală a tranziției = când pornește primul pește
const FOX_DELAY_MS = 1200       // cât stă vulpea la medalion înainte să sară (jocul crește între timp)
const FOX_FLIGHT_MS = LAUNCH_MS - FOX_DELAY_MS   // săritura aterizează exact la sfârșitul tranziției
const FIRST_FISH_PAUSE_MS = 700 // după aterizare vulpea are o clipă să se așeze; abia apoi apare primul pește + anunțul vocal
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export interface BuleleVulpiiOverlayConfig {
  lesson: Lesson
  distractorLessons: Lesson[]
  nextLesson: Lesson | null
  // Unde e medalionul vulpii din coloană (coordonate viewport) în clipa deschiderii. Dacă există,
  // vulpea zboară de acolo la vulpea din joc; dacă lipsește, jocul se deschide direct, ca înainte.
  fromRect?: FlightOrigin
  // Easy: joc continuu — cele 3 niveluri curg unul după altul, fără pauze, fără TRY AGAIN; nivelul e trecut indiferent de rezultat.
  easy?: boolean
}

export function BuleleVulpiiOverlay({
  config,
  onDone,
}: {
  config: BuleleVulpiiOverlayConfig
  onDone: () => void
}) {
  const [level, setLevel] = useState<BulelePestilorLevel>(1)
  // Live: comutarea Easy din pagină se aplică imediat (jocul curent se reia în noul regim).
  const easy = !!config.easy
  const mountedEasyRef = useRef(easy)
  const [result, setResult] = useState<BulelePestilorResult | null>(null)
  const [aq, setAq] = useState<{ remaining: number; total: number } | null>(null)
  const [closing, setClosing] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  // Reîncercări: la fiecare eșec (< 80%) apare în joc ovalul „TRY AGAIN” 2 secunde, apoi nivelul reîncepe.
  const [attempt] = useState(0)
  // După jocul cu pești la coloana „i”, apare cardul „Challenge - Read with EiC”.
  const [challenge, setChallenge] = useState(false)
  // Lansarea (buton central → joc care crește): `introMs` = cât amânăm primul pește (doar la prima deschidere).
  const [introMs] = useState(() => (prefersReducedMotion() ? 0 : LAUNCH_MS))
  const [launching, setLaunching] = useState(introMs > 0)
  useEffect(() => {
    if (!launching) return
    const t = setTimeout(() => setLaunching(false), LAUNCH_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Săritura vulpii de la medalion în joc: cât durează, vulpea din joc rămâne ascunsă (FoxFlight o arată la aterizare).
  const [flying, setFlying] = useState(introMs > 0 && !!config.fromRect)
  const handleLanded = useCallback(() => setFlying(false), [])

  // Închide cu un fade scurt (nu instant) — folosit la sfârșitul jocului,
  // la „Sari peste" și la „Ieși" din joc, ca revenirea în /learn să nu
  // fie un pop brusc.
  function closeAndFinish() {
    // Cardul „Challenge” se deschide după ultima coloană a fiecărei lecții: `i` (Lecția 1, card scris de mână)
    // și ultima coloană din fiecare lecție cu card în challenges.ts (Lecțiile 2–8).
    if ((config.lesson.id === 'i' || !!challengeAfter(config.lesson.id)) && !challenge) {
      setChallenge(true)
      return
    }
    setClosing(true)
    setTimeout(onDone, 260)
  }

  // Ce se întâmplă la finalul numărătorii: fie trece la nivelul următor
  // (rezultat OK, mai există un nivel), fie închide overlay-ul și continuă
  // lecția (nivelul 2 e gata, sau pragul nu a fost atins).
  const advancesLevel = !!result?.passed && level < 3

  // Easy: fără numărătoare și fără reîncercare — la sfârșitul unui nivel trece imediat la următorul (după nivelul 3, închide).
  useEffect(() => {
    if (!easy || !result) return
    if (level < 3) {
      setLevel(l => (l + 1) as BulelePestilorLevel)
      setResult(null)
    } else {
      closeAndFinish()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, easy])

  useEffect(() => {
    if (easy) { setCountdown(null); return }
    if (!result) {
      setCountdown(null)
      return
    }
    if (!result.passed) {
      setCountdown(null)
      // jocul însuși arată ovalul „TRY AGAIN” 2 secunde și reîncepe nivelul; aici doar golim rezultatul
      const t = setTimeout(() => setResult(null), 2000)
      return () => clearTimeout(t)
    }
    setCountdown(5)
    const id = setInterval(() => {
      setCountdown(c => (c === null ? c : c - 1))
    }, 1000)
    return () => clearInterval(id)
  }, [result, level, easy])

  useEffect(() => {
    if (countdown !== 0 || challenge) return
    if (advancesLevel) {
      setLevel(l => (l + 1) as BulelePestilorLevel)
      setResult(null)
      setCountdown(null)
    } else {
      closeAndFinish()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown])

  return (
    <div
      // is-launched: lansarea s-a terminat — cardul NU mai primește animația de apariție de bază (altfel s-ar „redeschide" după aterizare)
      className={`bulele-overlay${launching ? ' is-launching' : introMs > 0 ? ' is-launched' : ''}${closing ? ' bulele-overlay-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Vulpea la pescuit"
    >
      {/* dock-ul FoxHelper stă deasupra overlay-ului — îl ascundem cât joacă */}
      {/* medalionul din coloană (în spatele overlay-ului) își ascunde vulpea cât joacă: ea e acum în joc;
          vulpea din joc rămâne ascunsă cât zboară cea de la medalion */}
      {/* Cât zboară vulpea, scena din joc stă „fără ea": vulpea, undița (cu plută și fir) sunt ascunse, iar mișcarea
          lor de repaus e în PAUZĂ la faza 0 → la aterizare zburătoarea și vulpea reală sunt identice, iar legănarea
          reia lin de acolo (fără salt la schimb). */}
      <style>{`.fox-helper { display: none !important; } .aik-corner .aik-corner-head { visibility: hidden !important; }${flying ? ' .pf-fox { visibility: hidden !important; animation-play-state: paused !important; } .pf-fox .mascot-fox-anchor { animation-play-state: paused !important; } .pf-rod-rest { visibility: hidden !important; }' : ''}`}</style>
      {flying && config.fromRect && (
        <FoxFlight from={config.fromRect} onLand={handleLanded} delayMs={FOX_DELAY_MS} durationMs={FOX_FLIGHT_MS} />
      )}
      {launching && <div className="bulele-launch-btn" aria-hidden="true">🐟</div>}
      {challenge ? (
        challengeAfter(config.lesson.id)
          ? <GenericChallengeCard def={challengeAfter(config.lesson.id)!} onContinue={closeAndFinish} />
          : <ReadChallengeCard onContinue={closeAndFinish} />
      ) : (
      <div className="bulele-overlay-card pf-game-card">
        <p className="bulele-overlay-title has-aquarium" style={{ textAlign: 'center' }}>
          <span className="pf-title-fish" style={{ display: 'inline-block', verticalAlign: 'middle' }}><AquariumFish lesson={config.lesson} width={30} /></span>
          {aq && (easy
            // Easy: un singur acvariu cu 9 pești pentru toate cele 3 niveluri (3 pe nivel); dispar pe parcurs, fără reînnoire între niveluri
            ? <Aquarium
                lessons={[1, 2, 3].flatMap(() => aquariumLessons(config.lesson, config.distractorLessons, config.nextLesson, true))}
                total={aq.total * 3}
                remaining={aq.total * (3 - level) + aq.remaining}
              />
            : <Aquarium lessons={aquariumLessons(config.lesson, config.distractorLessons, config.nextLesson)} total={aq.total} remaining={aq.remaining} />)}
        </p>
        <p className="bulele-overlay-sub pf-practice">
          practice
        </p>

        {/* key={level} → fiecare schimbare de nivel primește propriul fade-in,
            în loc să apară brusc peste jocul anterior */}
        <div key={level} className="bulele-game-fade">
          <BulelePestilorGame
            key={`${config.lesson.id}-${level}-${attempt}-${easy ? 'e' : 's'}`}
            lesson={config.lesson}
            distractorLessons={config.distractorLessons}
            nextLesson={config.nextLesson}
            level={level}
            startDelayMs={level === 1 && attempt === 0 && easy === mountedEasyRef.current && introMs > 0 ? introMs + FIRST_FISH_PAUSE_MS : 0}
            onFinish={setResult}
            onProgress={(remaining, total) => setAq({ remaining, total })}
            continuous={easy}
            onExit={closeAndFinish}
          />
        </div>

        {!easy && result?.passed && (
          <div className="bulele-overlay-actions">
            <p className="bulele-overlay-countdown">
              {advancesLevel ? `Nivel ${level + 1} începe în` : 'Lecția continuă în'}{' '}
              <span key={countdown} className="bulele-overlay-countdown-num">
                {countdown}
              </span>
              …
            </p>
          </div>
        )}
      </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// Card „Challenge - Read with EiC” (după jocul cu pești la coloana „i”).
// Propoziția e colorată literă cu literă, ca în codul EiC: e roșu (i),
// e portocaliu, „ou” roz (ɔ), o verde (ʌ), e gri (mut), y roșu (i),
// a albastru (æ, ca la „cat”). Consoanele rămân negre.
// ─────────────────────────────────────────────────────────────────────────
const C_RED = '#CC0000', C_ORANGE = '#EE5B00', C_PINK = '#FF70B8'
const C_GREEN = '#008E40', C_GREY = '#8A8578', C_BLUE = '#00A2E0', C_INK = '#111'

interface Vow { key: string; say: string; silent?: boolean; accent?: Accent }
type RawSeg = [string, string, Vow?]

// key = textul pentru speakWord (are înregistrare MP3 pentru it / egg / odd / æ).
const RAW: Array<{ speak: string; segs: RawSeg[] }> = [
  { speak: 'He', segs: [['H', C_INK], ['e', C_RED, { key: 'it', say: '/i/' }]] },
  { speak: 'helps', segs: [['h', C_INK], ['e', C_ORANGE, { key: 'egg', say: '/e/' }], ['lps', C_INK]] },
  { speak: 'four', segs: [['f', C_INK], ['ou', C_PINK, { key: 'odd', say: '/o/', accent: 'en-GB' }], ['r', C_INK]] },
  { speak: 'lovely', segs: [['l', C_INK], ['o', C_GREEN, { key: 'ah', say: '/a/' }], ['v', C_INK],
    ['e', C_GREY, { key: '', say: '', silent: true }], ['l', C_INK], ['y', C_RED, { key: 'it', say: '/i/' }]] },
  { speak: 'cats', segs: [['c', C_INK], ['a', C_BLUE, { key: 'æ', say: '/æ/', accent: 'en-GB' }], ['ts', C_INK]] },
]
let vowelCounter = 0
const CHALLENGE = RAW.map(w => ({
  speak: w.speak,
  segs: w.segs.map(([t, c, v]) => ({ t, c, v, idx: v ? vowelCounter++ : -1 })),
}))
const VOWELS = CHALLENGE.flatMap(w => w.segs).filter(s => s.idx >= 0)
const FULL_SENTENCE = 'He helps four lovely cats.'
const CHEERS = ['Your turn!', 'Say it with me!', 'Great, again in your head!', 'Wonderful!', 'You can do it!']

// Piciorul pozei „arată” (public/mascot/v2/14_glasses_point.png): vârful labei, ca fracție din imagine.
const PAW_X = 0.89, PAW_Y = 0.41

function ReadChallengeCard({ onContinue }: { onContinue: () => void }) {
  const [active, setActive] = useState<number | null>(null)
  const [wordLit, setWordLit] = useState<number | null>(null)
  const [say, setSay] = useState('')
  const [done, setDone] = useState(false)
  const [stick, setStick] = useState<{ x: number; y: number; len: number; deg: number } | null>(null)
  const [flip, setFlip] = useState(false)
  const [vowelPop, setVowelPop] = useState(true)   // true = doar vocala se umflă (arătarea vocalelor); false = citirea înceată: toate literele cuvântului, egal

  const stageRef = useRef<HTMLDivElement | null>(null)
  const foxRef = useRef<HTMLImageElement | null>(null)
  const vowelEls = useRef<(HTMLSpanElement | null)[]>([])
  const tokRef = useRef(0)

  // ── Bagheta: de la laba vulpii până deasupra vocalei active (vulpea se oglindește
  //    când vocala e în stânga ei). ──
  const measure = useCallback(() => {
    if (active === null) { setStick(null); return }
    const stage = stageRef.current, fox = foxRef.current, el = vowelEls.current[active]
    if (!stage || !fox || !el) return
    const sr = stage.getBoundingClientRect(), fr = fox.getBoundingClientRect(), vr = el.getBoundingClientRect()
    const tx = vr.left + vr.width / 2 - sr.left
    const ty = vr.top + vr.height / 2 - el.offsetHeight * 0.62 - 2 - sr.top   // baghetă ceva mai lungă: vârful mai aproape de literă (ca la Challenge 2–8)
    const foxCx = fr.left + fr.width / 2 - sr.left
    const flipped = tx < foxCx
    setFlip(flipped)
    const px = fr.left - sr.left + fr.width * (flipped ? 1 - PAW_X : PAW_X)
    const py = fr.top - sr.top + fr.height * PAW_Y
    setStick({ x: px, y: py, len: Math.hypot(tx - px, ty - py), deg: (Math.atan2(ty - py, tx - px) * 180) / Math.PI })
  }, [active])

  useEffect(() => {
    measure()
    const t = setTimeout(measure, 60)
    window.addEventListener('resize', measure)
    return () => { clearTimeout(t); window.removeEventListener('resize', measure) }
  }, [measure])

  const run = useCallback(async () => {
    const tok = ++tokRef.current
    const alive = () => tokRef.current === tok
    const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
    const until = (h: { promise: Promise<void> }, max: number) => Promise.race([h.promise, wait(max)])

    setDone(false); setActive(null); setWordLit(null); setVowelPop(true)

    // 1) Vulpea arată fiecare vocală (se umflă) și te îndeamnă s-o spui.
    setSay('Look! I point at each vowel — then you say it.')
    await wait(800); if (!alive()) return
    let n = 0
    for (const s of VOWELS) {
      if (!alive()) return
      setActive(s.idx)
      if (s.v!.silent) {
        setSay('Shhh… silent e! We do not say it.')
        await wait(930)
      } else {
        setSay(`Listen: ${s.v!.say}`)
        await wait(200); if (!alive()) return
        await until(speakWord(s.v!.key, { accent: s.v!.accent, raw: true }), 3500)
        if (!alive()) return
        setSay(`${CHEERS[n++ % CHEERS.length]} Say ${s.v!.say}`)
        await wait(730)
      }
    }
    if (!alive()) return

    // 2) O dată rar, pe vocale: cuvânt cu cuvânt, vocalele se aprind pe rând.
    setActive(null)
    setVowelPop(false)
    setSay('Now we read slowly — vowel by vowel.')
    await wait(800)
    for (let wi = 0; wi < CHALLENGE.length; wi++) {
      if (!alive()) return
      const w = CHALLENGE[wi]
      setWordLit(wi)
      const h = speakWord(w.speak, { rate: 0.5, raw: true })
      for (const sg of w.segs) {
        if (sg.idx < 0) continue
        setActive(sg.idx)
        await wait(233)
        if (!alive()) return
      }
      await until(h, 3000)
      await wait(500)
    }
    setWordLit(null); setActive(null)
    if (!alive()) return

    // 3) O dată complet, toată propoziția.
    setSay('And now the whole sentence!')
    // la citirea cu ritm normal literele nu fac nimic (fără umflare, fără efecte)
    await wait(1500); if (!alive()) return
    await until(speakWord(FULL_SENTENCE, { raw: true }), 6000)
    if (!alive()) return
    setSay('Great reading! 🎉')
    setDone(true)
  }, [])

  useEffect(() => {
    void run()
    return () => {
      tokRef.current++
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
    }
  }, [run])

  return (
    <div className="bulele-overlay-card read-challenge-card">
      <p className="bulele-overlay-title">Challenge - Read with EiC</p>
      <p className="read-challenge-say" aria-live="polite">{say}</p>

      <div className="read-challenge-stage" ref={stageRef}>
        <img
          ref={foxRef}
          className={`read-challenge-fox${flip ? ' is-flipped' : ''}`}
          src="/mascot/v2/14_glasses_point.png"
          alt="Vulpea cu ochelari arată cu bagheta"
          width={150}
          height={150}
        />
        {stick && (
          <div
            className="read-challenge-stick"
            aria-hidden="true"
            style={{ left: stick.x, top: stick.y, width: stick.len, transform: `rotate(${stick.deg}deg)` }}
          />
        )}
        <p className="read-challenge-sentence" aria-label={FULL_SENTENCE}>
          {CHALLENGE.map((word, wi) => (
            <Fragment key={wi}>
            <span className={`read-challenge-word${wordLit === wi ? ' is-lit' : ''}`}>
              {word.segs.map((sg, si) =>
                sg.idx >= 0 ? (
                  <span
                    key={si}
                    ref={el => { vowelEls.current[sg.idx] = el }}
                    className={`rc-vowel${active === sg.idx && vowelPop ? ' is-on' : ''}`}
                    style={sg.c === C_GREEN ? { color: sg.c, textDecoration: 'underline', textDecorationColor: sg.c, textDecorationThickness: '.08em', textUnderlineOffset: '.12em' } : { color: sg.c }}
                  >{sg.t}</span>
                ) : (
                  <span key={si} style={{ color: sg.c }}>{sg.t}</span>
                )
              )}
            </span>
            {wi === CHALLENGE.length - 1 ? '.' : ' '}
            </Fragment>
          ))}
        </p>
      </div>

      <div className="bulele-overlay-actions">
        {done && (
          <button className="bulele-overlay-skip" onClick={() => void run()}>↺ Again</button>
        )}
        <button className="bulele-overlay-skip read-challenge-next" onClick={onContinue}>Next →</button>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// Card „Challenge - Read with EiC” pentru lecțiile 2–8 (date în ./challenges.ts).
// Același scenariu ca la Lecția 1: (1) vulpea arată fiecare sunet-țintă, el se ridică și revine (rc-vowel-lift, ca vocala din Lecția 1), și îl rostește;
// (2) citire înceată, cuvânt cu cuvânt (tot cuvântul se umflă și se desumflă egal); (3) propoziția întreagă, fără efecte.
// Cuvintele sunt desenate cu motorul EiC (WordRenderer), deci au exact culorile din restul aplicației; literele-țintă
// sunt nodurile marcate prin `pulseRange` (clasa eic-pulse-keep).
// ─────────────────────────────────────────────────────────────────────────
function GenericChallengeCard({ def, onContinue }: { def: ChallengeDef; onContinue: () => void }) {
  const [active, setActive] = useState<{ wi: number; ti: number } | null>(null)
  const [wordLit, setWordLit] = useState<number | null>(null)
  const [say, setSay] = useState('')
  const [done, setDone] = useState(false)
  const [stick, setStick] = useState<{ x: number; y: number; len: number; deg: number } | null>(null)
  const [flip, setFlip] = useState(false)
  const [pointMode, setPointMode] = useState(true)   // true: litera-țintă se ridică și revine; false: citirea înceată (fără efect pe literele-țintă)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const foxRef = useRef<HTMLImageElement | null>(null)
  const wordEls = useRef<(HTMLSpanElement | null)[]>([])
  const tokRef = useRef(0)

  const nodesByWord = useMemo(() => def.words.map(w => {
    const nodes = processIpa(w.text, w.ipa)
    if (!w.black) return nodes
    // literele marcate `black` se desenează negre (nu mute/estompate); un nod cu mai multe litere
    // (ex. „re” din pleasure) se desparte, ca doar litera marcată să devină neagră
    let off = 0
    return nodes.flatMap(n => {
      const t = n.t ?? '', o = off; off += t.length
      const inB = (i: number) => w.black!.some(r => o + i >= r[0] && o + i < r[1])
      if (t.length > 1 && [...t].some((_, i) => inB(i)) && ![...t].every((_, i) => inB(i))) {
        return [...t].map((ch, i) => ({ ...n, t: ch, c: inB(i) ? '#000000' : n.c }))
      }
      return [t.length && inB(0) ? { ...n, c: '#000000' } : n]
    })
  }), [def])
  const targets = useMemo(
    () => def.words.flatMap((w, wi) => w.targets.map((t, ti) => ({ wi, ti, t }))),
    [def],
  )

  // Bagheta: de la laba vulpii până deasupra literelor-țintă active (nodurile cu clasa eic-pulse-keep).
  const measure = useCallback(() => {
    if (!active) { setStick(null); return }
    const stage = stageRef.current, fox = foxRef.current
    const segs = wordEls.current[active.wi]?.querySelectorAll<HTMLElement>('.eic-pulse-keep')
    if (!stage || !fox || !segs || segs.length === 0) return
    const first = segs[0].getBoundingClientRect(), last = segs[segs.length - 1].getBoundingClientRect()
    const sr = stage.getBoundingClientRect(), fr = fox.getBoundingClientRect()
    const cx = (first.left + last.right) / 2 - sr.left
    const tx = cx
    const ty = first.top + first.height / 2 - segs[0].offsetHeight * 0.62 - 2 - sr.top   // baghetă ceva mai lungă: vârful mai aproape de literă (mai ales pe rândul 2)
    const foxCx = fr.left + fr.width / 2 - sr.left
    const flipped = tx < foxCx
    setFlip(flipped)
    const px = fr.left - sr.left + fr.width * (flipped ? 1 - PAW_X : PAW_X)
    const py = fr.top - sr.top + fr.height * PAW_Y
    setStick({ x: px, y: py, len: Math.hypot(tx - px, ty - py), deg: (Math.atan2(ty - py, tx - px) * 180) / Math.PI })
  }, [active])

  useEffect(() => {
    measure()
    const t = setTimeout(measure, 60)
    window.addEventListener('resize', measure)
    return () => { clearTimeout(t); window.removeEventListener('resize', measure) }
  }, [measure])

  const run = useCallback(async () => {
    const tok = ++tokRef.current
    const alive = () => tokRef.current === tok
    const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
    const until = (h: { promise: Promise<void> }, max: number) => Promise.race([h.promise, wait(max)])

    setDone(false); setActive(null); setWordLit(null); setPointMode(true)

    // 1) Vulpea arată fiecare sunet-țintă (se ridică, apoi revine) și te îndeamnă să-l spui.
    setSay('Look! I point at each sound — then you say it.')
    await wait(800); if (!alive()) return
    let n = 0
    for (const { wi, ti, t } of targets) {
      if (!alive()) return
      setActive({ wi, ti })
      setSay(`Listen: ${challengeSay(t.say)}`)
      await wait(200); if (!alive()) return
      await until(speakWord(t.key, { accent: t.accent, raw: true }), 3500)
      if (!alive()) return
      setSay(`${CHEERS[n++ % CHEERS.length]} Say ${challengeSay(t.say)}`)
      await wait(730)
    }
    if (!alive()) return

    // 2) O dată rar: cuvânt cu cuvânt; tot cuvântul se umflă și se desumflă, bagheta trece peste sunete.
    setActive(null)
    setPointMode(false)
    setSay('Now we read slowly — sound by sound.')
    await wait(800)
    for (let wi = 0; wi < def.words.length; wi++) {
      if (!alive()) return
      const w = def.words[wi]
      setWordLit(wi)
      const h = speakWord(w.speak ?? w.text, { rate: 0.5, raw: true })
      for (let ti = 0; ti < w.targets.length; ti++) {
        setActive({ wi, ti })
        await wait(233)
        if (!alive()) return
      }
      await until(h, 3000)
      await wait(500)
    }
    setWordLit(null); setActive(null)
    if (!alive()) return

    // 3) O dată complet, toată propoziția — literele nu fac nimic.
    setSay('And now the whole sentence!')
    await wait(1500); if (!alive()) return
    await until(speakWord(def.sentence, { raw: true }), 6000)
    if (!alive()) return
    setSay('Great reading! 🎉')
    setDone(true)
  }, [def, targets])

  useEffect(() => {
    void run()
    return () => {
      tokRef.current++
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
    }
  }, [run])

  return (
    <div className="bulele-overlay-card read-challenge-card">
      <p className="bulele-overlay-title">Challenge - Read with EiC</p>
      <p className="read-challenge-say" aria-live="polite">{ringify(say)}</p>

      <div className="read-challenge-stage" ref={stageRef}>
        <img
          ref={foxRef}
          className={`read-challenge-fox${flip ? ' is-flipped' : ''}`}
          src="/mascot/v2/14_glasses_point.png"
          alt="Vulpea cu ochelari arată cu bagheta"
          width={150}
          height={150}
        />
        {stick && (
          <div
            className="read-challenge-stick"
            aria-hidden="true"
            style={{ left: stick.x, top: stick.y, width: stick.len, transform: `rotate(${stick.deg}deg)` }}
          />
        )}
        <p className={`read-challenge-sentence${pointMode ? ' rc-point' : ''}`} aria-label={def.sentence}>
          {def.words.map((w, wi) => (
            <Fragment key={wi}>
              <span
                ref={el => { wordEls.current[wi] = el }}
                className={`read-challenge-word${wordLit === wi ? ' is-lit' : ''}`}
              >
                <WordRenderer
                  nodes={nodesByWord[wi]}
                  wordStr={w.text}
                  pulseRange={active && active.wi === wi ? w.targets[active.ti].range : undefined}
                  pulseKeep
                  pulseLiftLetters
                  zhDisplay={!!def.zhDisplay}
                />
              </span>
              {w.after}
            </Fragment>
          ))}
        </p>
      </div>

      <div className="bulele-overlay-actions">
        {done && (
          <button className="bulele-overlay-skip" onClick={() => void run()}>↺ Again</button>
        )}
        <button className="bulele-overlay-skip read-challenge-next" onClick={onContinue}>Next →</button>
      </div>
    </div>
  )
}
