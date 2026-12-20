'use client'

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { AvatarIcon } from './AvatarIcon'

/** Les deux têtes du duel de visages (emojis en ligne ; retirés, un singe les remplace). */
export const FACES = ['whentherockissus.gif', 'em-heheboy.webp'] as const

const center = 'absolute inset-0 flex items-center justify-center px-[1.2vw]'
const at = (seconds: number, more?: Record<string, string>) => ({ animationDelay: `${seconds}s`, ...more }) as CSSProperties

/** Titre d'une case ; après une virgule, il passe à la ligne (« LA TAILLE, / ÇA COMPTE ? »). */
export function TitleLines({ title }: { title: string }) {
  const [first, ...rest] = title.split(/(?<=,) /)
  return rest.length ? <>{first}<br />{rest.join(' ')}</> : <>{title}</>
}
export function ProgrammeTitle({ title, className = '', style }: { title: string; className?: string; style?: CSSProperties }) {
  return <div className={center}><p className={`text-balance ${className}`} style={style}><TitleLines title={title} /></p></div>
}

const REDUCED = '(prefers-reduced-motion: reduce)'
function subscribeReduced(cb: () => void) {
  const m = window.matchMedia(REDUCED)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

/** Mise en scène d'un jeu à son arrivée au programme : elle dit de quoi il s'agit, puis laisse place à son nom. */
export function ProgrammeFx({ id, title }: { id: string; title: string }) {
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false)
  const Fx = reduced ? undefined : FX[id]
  return Fx ? <Fx title={title} /> : <ProgrammeTitle title={title} />
}

const FX: Record<string, (p: { title: string }) => ReactNode> = {
  'swap-face': Swap, 'juste-prix': Euros, drapeaux: Flags, calcul: Digits, visages: Heads, classement: Ranking, orthographe: Spelling, comparaison: Sizes, surprise: Mystery,
}

/** Trois points d'interrogation tombent un à un, puis le nom de la catégorie. */
function Mystery({ title }: { title: string }) {
  return (
    <>
      <div aria-hidden className={`pg-vanish gap-[2vw] text-[13vh] leading-none text-gold ${center}`} style={at(1.9)}>
        {[0, 1, 2].map((i) => <span key={i} className="pg-flag" style={at(0.3 + i * 0.45)}>?</span>)}
      </div>
      <ProgrammeTitle title={title} className="pg-pop" style={at(2.2)} />
    </>
  )
}

/** Deux cases, « Face » et « Swap », échangent leurs places puis n'en font plus qu'une. */
function Swap({ title }: { title: string }) {
  const [left, ...right] = title.split(' ')
  const half = 'absolute inset-y-0 flex w-[46%] items-center justify-center rounded-[1.4vw] border-[0.35vh] border-gold-light bg-[#5a2a22]'
  return (
    <>
      <div aria-hidden className={`pg-swap-left left-0 ${half}`}>{left}</div>
      <div aria-hidden className={`pg-swap-right right-0 ${half}`}>{right.join(' ')}</div>
      <ProgrammeTitle title={title} className="pg-appear" style={at(2.5)} />
    </>
  )
}

const EUROS = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37) % 97, size: 1.6 + ((i * 7) % 5) * 0.55, delay: ((i * 11) % 34) * 0.075, time: 1.1 + ((i * 5) % 4) * 0.18, turn: ((i * 53) % 120) - 60,
}))
/** Cascade d'euros dans la case. */
function Euros({ title }: { title: string }) {
  return (
    <>
      <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[1.4vw]">
        {EUROS.map((e, i) => (
          <span key={i} className="pg-euro absolute top-0 text-gold" style={{ left: `${e.left}%`, fontSize: `${e.size}vw`, animationDelay: `${e.delay}s`, animationDuration: `${e.time}s`, '--turn': `${e.turn}deg` } as CSSProperties}>€</span>
        ))}
      </div>
      <ProgrammeTitle title={title} className="pg-pop [text-shadow:0_0_1.2vw_#2b0710,0_0_0.5vw_#2b0710]" style={at(1.3)} />
    </>
  )
}

const bands = (dir: string, a: string, b: string, c: string) => `linear-gradient(${dir}, ${a} 33.3%, ${b} 33.3% 66.6%, ${c} 66.6%)`
const FLAGS = [
  bands('90deg', '#1f3f9a', '#fff', '#d8262f'),
  'radial-gradient(circle at center, #c8102e 0 29%, #fff 30%)',
  bands('180deg', '#151515', '#d8262f', '#f5c518'),
  bands('90deg', '#12884a', '#fff', '#d8262f'),
  'linear-gradient(90deg, transparent 30%, #fecc02 30% 43%, transparent 43%), linear-gradient(180deg, #0b5ea8 40%, #fecc02 40% 60%, #0b5ea8 60%)',
  bands('90deg', '#151515', '#f5c518', '#d8262f'),
]
/** Un tableau de six drapeaux, hissés un par un. */
function Flags({ title }: { title: string }) {
  return (
    <>
      <div aria-hidden className={`pg-vanish ${center}`} style={at(2)}>
        <div className="grid grid-cols-3 gap-x-[1.1vw] gap-y-[1.6vh]">
          {FLAGS.map((background, i) => <span key={i} className="pg-flag h-[6vh] w-[5vw] rounded-[0.3vw] shadow-[0_0.4vh_1vh_rgba(0,0,0,0.5)]" style={at(0.3 + i * 0.2, { background })} />)}
        </div>
      </div>
      <ProgrammeTitle title={title} className="pg-pop" style={at(2.3)} />
    </>
  )
}

const DIGITS = '7+3×9=48−5÷216'
const TICK_MS = 70
/** Des chiffres qui défilent, puis se changent en lettres, de gauche à droite. */
function Digits({ title }: { title: string }) {
  const [tick, setTick] = useState(0)
  const last = 20 + title.length * 2
  useEffect(() => {
    const id = setInterval(() => setTick((t) => (t >= last ? t : t + 1)), TICK_MS)
    return () => clearInterval(id)
  }, [last])
  return (
    <Letters title={title} letter={(char, i) => {
      const done = tick >= 20 + i * 2
      return (
        // La lettre garde sa place : rien ne bouge pendant que les chiffres défilent.
        <span key={i} className="relative inline-block">
          <span className={done ? '' : 'invisible'}>{char}</span>
          {done ? null : <span className="absolute inset-0 flex items-center justify-center text-[0.72em] text-cream">{DIGITS[(i * i * 7 + i * 11 + tick * tick * 3 + i * tick * 5) % DIGITS.length]}</span>}
        </span>
      )
    }} />
  )
}

/** Titre lettre par lettre, sans couper un mot en deux lignes. `i` : rang de la lettre, espaces non comptés ; `under` : sous chaque mot. */
function Letters({ title, letter, under }: { title: string; letter: (char: string, i: number) => ReactNode; under?: ReactNode }) {
  const words = title.split(' ')
  return (
    <div className={center}>
      <p aria-hidden className="text-balance">
        {words.map((w, k) => {
          const before = words.slice(0, k).join('').length
          return <span key={k}>{k ? ' ' : ''}<span className="relative inline-block whitespace-nowrap">{[...w].map((c, j) => letter(c, before + j))}{under}</span></span>
        })}
      </p>
    </div>
  )
}

/** Deux têtes foncent l'une sur l'autre ; au choc, le nom du jeu. */
function Heads({ title }: { title: string }) {
  return (
    <>
      <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[1.4vw]">
        <div className="absolute inset-y-0 left-1/2 flex -translate-x-full items-center"><span className="pg-head-left"><AvatarIcon id={FACES[0]} size="17vh" /></span></div>
        <div className="absolute inset-y-0 left-1/2 flex items-center"><span className="pg-head-right"><AvatarIcon id={FACES[1]} size="17vh" /></span></div>
        <div className="pg-flash absolute inset-0 bg-gold-light" />
      </div>
      <ProgrammeTitle title={title} className="pg-pop" style={at(1.75)} />
    </>
  )
}

const BARS = [88, 62, 76, 54, 82, 46, 70, 58]
/** Une liste de 1 à 8 qui se remplit, puis s'efface. */
function Ranking({ title }: { title: string }) {
  return (
    <>
      <div aria-hidden className={`pg-vanish ${center}`} style={at(2.6)}>
        <ol className="grid w-full grid-flow-col grid-cols-2 grid-rows-4 gap-x-[1.4vw] gap-y-[0.9vh] text-[3vh]">
          {BARS.map((w, i) => (
            <li key={i} className="pg-rank flex items-center gap-[0.6vw] leading-none" style={at(0.3 + i * 0.25)}>
              <span className="w-[1.6em] text-right tabular-nums">{i + 1}.</span>
              <span className="h-[1.5vh] rounded-full bg-cream/70" style={{ width: `${w * 0.7}%` }} />
            </li>
          ))}
        </ol>
      </div>
      <ProgrammeTitle title={title} className="pg-pop" style={at(2.95)} />
    </>
  )
}

/** Vague rouge du correcteur d'orthographe. */
const WAVE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9" preserveAspectRatio="none"><path d="M0 4.5Q4 -2 8 4.5T16 4.5" fill="none" stroke="#ff5a4f" stroke-width="2"/></svg>')}")`
/** Lettres voisines interverties (première de chaque paire, espaces non comptés) : « Deul d'rotohgarhpe ». */
const SWAPPED = [1, 6, 9, 12, 14]
/** Le nom du jeu mal écrit, souligné comme une faute ; les lettres reprennent ensuite leur place, paire par paire. */
function Spelling({ title }: { title: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const letters = [...(box.current?.querySelectorAll<HTMLElement>('[data-letter]') ?? [])]
    for (const i of SWAPPED) {
      const [a, b] = [letters[i], letters[i + 1]]
      if (!a || !b) continue
      a.style.setProperty('--from', `${b.offsetWidth}px`)
      b.style.setProperty('--from', `${-a.offsetWidth}px`)
    }
  }, [title])
  return (
    <div ref={box}>
      <Letters title={title} under={<span className="pg-mistake absolute inset-x-0 top-full h-[0.9vh] bg-[length:1.6vh_0.9vh] bg-repeat-x" style={{ backgroundImage: WAVE }} />} letter={(char, i) => {
        const pair = SWAPPED.findIndex((s) => s === i || s + 1 === i)
        return <span key={i} data-letter className={`inline-block ${pair < 0 ? '' : SWAPPED[pair] === i ? 'pg-letter-up' : 'pg-letter-down'}`} style={pair < 0 ? undefined : at(2.2 + pair * 0.3)}>{char}</span>
      }} />
    </div>
  )
}

/** « LA TAILLE, » énorme et « ÇA COMPTE ? » minuscule, puis l'inverse, puis à égalité. */
function Sizes({ title }: { title: string }) {
  const [first, ...rest] = title.split(/(?<=,) /)
  return (
    <div className={center}>
      <p className="whitespace-nowrap"><span className="pg-size-first block">{first}</span><span className="pg-size-second block">{rest.join(' ')}</span></p>
    </div>
  )
}
