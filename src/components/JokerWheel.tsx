'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { pictureRatio, playCaseSound, stopCaseSound, useAmbiancePictures, useFreshPicture } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { TeamName } from '@/components/TeamName'
import { TrophyScene } from '@/components/TrophyScene'
import { wheelDefaultSound, wheelDiskSlot, wheelSlot, wheelSoundSlot } from '@/lib/ambiance'
import { DEFAULT_WHEEL, diskFrame, landingAngle, wheelColor, wheelEase, wheelLegend, wheelSegments, wheelSpinMs, type WheelConfig, type WheelSegment } from '@/lib/wheel'

const R = 100
const BULBS = 22

type Slice = WheelSegment & { image?: string }

/** Point du cercle à l'angle `deg` (0 = en haut, sens horaire). */
function polar(deg: number, r: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180
  // Arrondi : le serveur et le navigateur ne calculent pas toujours les mêmes dernières décimales (écart d'hydratation).
  const round = (v: number) => Math.round(v * 1000) / 1000
  return [round(r * Math.cos(a)), round(r * Math.sin(a))]
}

function slicePath(i: number, n: number): string {
  const a0 = (i * 360) / n
  const a1 = ((i + 1) * 360) / n
  const [x0, y0] = polar(a0, R)
  const [x1, y1] = polar(a1, R)
  return `M0 0 L${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} Z`
}

/** Image nettement plus large que haute (un geste, une scène) : montrée entière dans un cadre ; les autres, en rond. */
const isWide = (url: string) => pictureRatio(url) >= 1.3

const frameOf = (url: string, n: number) => {
  const wide = isWide(url)
  const frame = diskFrame(wide ? pictureRatio(url) : null, n)
  return { ...frame, round: wide ? 3 : frame.w / 2 }
}

/** Le disque seul (sans rotation) : cases, images ou emojis, anneau d'ampoules. Aucun texte : la liste à côté dit tout. `mini` : en vignette, moins d'ampoules et elles ne clignotent pas. */
function Disk({ segments, mini = false }: { segments: Slice[]; mini?: boolean }) {
  const bulbs = mini ? 12 : BULBS
  const n = segments.length
  const slice = 360 / n
  const emoji = diskFrame(null, n)
  return (
    <svg viewBox="-112 -112 224 224" className="h-full w-full" aria-hidden>
      <defs>
        {/* Relief : lumière au centre, ombre au bord. */}
        <radialGradient id="roue-relief">
          <stop offset="20%" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="62%" stopColor="#fff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.34" />
        </radialGradient>
        {/* Or poli du Singe d'Or, du centre vers le bord. */}
        <radialGradient id="roue-singe" gradientUnits="userSpaceOnUse" cx={0} cy={0} r={R}>
          <stop offset="22%" stopColor="#fffdf0" />
          <stop offset="48%" stopColor="#ffe07a" />
          <stop offset="70%" stopColor="#fff6cf" />
          <stop offset="100%" stopColor="#ffc93c" />
        </radialGradient>
        <linearGradient id="roue-or" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff0bd" />
          <stop offset="45%" stopColor="#d9ae52" />
          <stop offset="100%" stopColor="#8a6224" />
        </linearGradient>
      </defs>
      <circle r={111} fill="#4a3210" />
      <circle r={109} fill="url(#roue-or)" />
      <circle r={R + 1.6} fill="#4a3210" />
      {segments.map((s, i) => {
        const bg = s.case === 'singe' && !s.color ? 'url(#roue-singe)' : wheelColor({ ...s, id: s.case }, i)
        // Dernière case restante : le disque entier (un arc de 360° ne se dessine pas).
        return n === 1
          ? <circle key={s.id} r={R} fill={bg} />
          : <path key={s.id} d={slicePath(i, n)} fill={bg} stroke="#e8c77a" strokeWidth={0.9} />
      })}
      <circle r={R} fill="url(#roue-relief)" />
      {segments.map((s, i) => {
        const frame = s.image ? frameOf(s.image, n) : null
        return (
          <g key={s.id} transform={`rotate(${(i + 0.5) * slice})`}>
            {frame ? (
              <>
                <image href={s.image} x={-frame.w / 2} y={-frame.top} width={frame.w} height={frame.h} preserveAspectRatio="xMidYMid slice" style={{ clipPath: `inset(0 round ${frame.round}px)` }} />
                <rect x={-frame.w / 2} y={-frame.top} width={frame.w} height={frame.h} rx={frame.round} fill="none" stroke="url(#roue-or)" strokeWidth={1.3} />
              </>
            ) : (
              <text y={emoji.h / 2 - emoji.top} textAnchor="middle" dominantBaseline="middle" fontSize={emoji.h * 0.66}>{s.emoji}</text>
            )}
          </g>
        )
      })}
      {Array.from({ length: bulbs }, (_, k) => {
        const [x, y] = polar((k * 360) / bulbs, 105.6)
        return <circle key={k} cx={x} cy={y} r={mini ? 4 : 2.2} fill="#fffbe8" className={mini ? undefined : 'twinkle'} style={{ animationDelay: `${(k % 2) * 1.2}s` }} />
      })}
    </svg>
  )
}

type Pictures = ReturnType<typeof useAmbiancePictures>
/** Images choisies par l'organisateur pour une case : sur la roue, et en grand quand elle sort ; l'une remplace l'autre si elle manque. */
const diskPicture = (p: Pictures, s: WheelSegment): string | undefined => p[wheelDiskSlot(s.case)] ?? p[wheelSlot(s.case)]
const bigPicture = (p: Pictures, s: WheelSegment): string | undefined => p[wheelSlot(s.case)] ?? p[wheelDiskSlot(s.case)]

/** Vignette de la roue de l'organisateur, entière : ses cases, ses couleurs et ses images, avec l'aiguille et le moyeu. */
export function MiniWheel({ config = DEFAULT_WHEEL, className = '' }: { config?: WheelConfig; className?: string }) {
  const pictures = useAmbiancePictures()
  return (
    <span aria-hidden className={`relative inline-block aspect-square shrink-0 ${className}`}>
      <Disk mini segments={wheelSegments(config).map((s) => ({ ...s, image: diskPicture(pictures, s) }))} />
      <svg viewBox="-112 -112 224 224" className="absolute inset-0 h-full w-full">
        <circle r={20} fill="#5a1020" stroke="#e8c77a" strokeWidth={6} />
        <path d="M-15 -112 H15 L0 -78 Z" fill="#e8c77a" stroke="#4a3210" strokeWidth={4} strokeLinejoin="round" />
      </svg>
    </span>
  )
}

const TONE: Record<WheelSegment['tone'], { text: string; bar: string }> = {
  bonus: { text: 'text-emerald-300', bar: 'bg-emerald-300' },
  neutral: { text: 'text-cream/80', bar: 'bg-cream/60' },
  malus: { text: 'text-red-300', bar: 'bg-red-400' },
}

/** Taille des lignes (1 : normale) : réduite quand il y a beaucoup de cases ou de longs textes, pour que tout tienne. */
function legendScale(rows: { segment: WheelSegment; count: number }[], secret: boolean): number {
  const width = Math.max(...rows.map(({ segment: s, count }) => 21 + (s.label.length + (count > 1 ? 3 : 0)) * (secret ? 2.1 : 1.8) + (secret ? 0 : s.detail.length) * 1.2))
  return Math.min(1, 76 / (6.5 * rows.length + 1.5), 86 / width)
}

/** Ce qu'il y a sur la roue, présenté comme un menu de gala ; les cases déjà tirées y restent, rayées. */
function Legend({ config, pool, pictures }: { config: WheelConfig; pool: number[]; pictures: Pictures }) {
  const rows = wheelLegend(config, pool).map((r) => ({ ...r, segment: { ...r.segment, image: diskPicture(pictures, r.segment) } }))
  // Une partie commencée avant ce réglage ne l'a pas : secrète.
  const secret = config.secret !== false
  const u = legendScale(rows, secret)
  return (
    <ul className={`flex flex-col text-left ${secret ? 'mx-auto w-max min-w-[30vw]' : ''}`} aria-label="Cases de la roue" style={{ '--u': `${u}vh` } as CSSProperties}>
      {rows.map(({ segment: s, count }, i) => {
        const left = count > 0
        // Un peu d'air entre bonus, neutres et malus.
        const gap = i === 0 ? '' : rows[i - 1].segment.tone !== s.tone ? 'mt-[calc(var(--u)*1.5)]' : 'mt-[calc(var(--u)*0.5)]'
        return (
          <li key={s.id} className={`${gap} relative flex h-[calc(var(--u)*6)] items-center gap-[calc(var(--u)*1.4)] overflow-hidden whitespace-nowrap rounded-xl pl-[calc(var(--u)*1.8)] pr-[calc(var(--u)*2)] ${left ? 'bg-black/35' : 'bg-black/15'}`}>
            <span aria-hidden className={`absolute inset-y-0 left-0 w-[0.6vh] ${TONE[s.tone].bar} ${left ? '' : 'opacity-25'}`} />
            <span className={`flex h-[calc(var(--u)*5.2)] w-[calc(var(--u)*8)] shrink-0 items-center justify-center text-[length:calc(var(--u)*4.2)] leading-none ${left ? '' : 'opacity-35 grayscale'}`}>
              {s.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.image} alt="" className={`ring-2 ring-gold/80 ${isWide(s.image) ? 'h-auto max-h-full w-auto max-w-full rounded-md' : 'h-full w-[calc(var(--u)*5.2)] rounded-full object-cover'}`} />
              ) : s.emoji}
            </span>
            <span className={`relative ${secret ? 'text-[length:calc(var(--u)*3.9)]' : 'text-[length:calc(var(--u)*3.4)]'} font-bold leading-none ${left ? TONE[s.tone].text : 'text-cream/35'}`}>
              {s.label}{count > 1 ? ` ×${count}` : ''}
              {left ? null : (
                // Déjà tirée : un trait doré, tracé de gauche à droite, suffit à le dire.
                <span aria-hidden className="wheel-strike absolute left-[-3%] top-1/2 h-[0.45vh] w-[106%] -translate-y-1/2 rounded-full bg-[#e8c77a]" />
              )}
            </span>
            {secret || !left ? null : <>
            <span aria-hidden className="min-w-[calc(var(--u)*3)] flex-1 translate-y-[0.8vh] border-b-[0.35vh] border-dotted border-gold/45" />
            <span className="text-[length:calc(var(--u)*2.4)] leading-none text-cream/90">{s.detail}</span>
            </>}
          </li>
        )
      })}
    </ul>
  )
}

export interface WheelView { spin: number; teamId: string; pool: number[]; segment: number | null; startedAt: number | null; by?: string; calledBy?: string; show?: boolean }

/**
 * Roue des jokers plein écran sur la télé : d'abord affichée, immobile ; elle tourne quand l'animateur la lance.
 * La rotation dépend de l'heure serveur du lancement : une télé rechargée en cours de route reprend au bon endroit
 * et s'arrête sur la même case. À monter avec `key={wheel.spin}` (chaque roue repart d'un état neuf).
 */
export function JokerWheel({ wheel, config = DEFAULT_WHEEL, teams, leaving = false, locked = false, replay }: {
  wheel: WheelView
  /** Réglages de l'Atelier (absents : la roue d'origine). */
  config?: WheelConfig
  teams: { id: string; name: string; color: string }[]
  /** Disparition en cours (la roue vient d'être rangée). */
  leaving?: boolean
  /** Téléphones bloqués : c'est l'animateur qui lance. */
  locked?: boolean
  /** Dernier son joué à la demande : si c'est celui de la case sortie (ou sans `case`), son image animée repart avec lui. */
  replay?: { n: number; case?: string }
}) {
  const diskRef = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)
  // Le petit logo tient la place tant que la statuette 3D n'est pas dessinée (ou sans WebGL).
  const [statue, setStatue] = useState(false)
  const showStatue = useCallback(() => setStatue(true), [])
  // Mèmes et visages choisis par l'organisateur, à la place des emojis.
  const pictures = useAmbiancePictures()
  const all = wheelSegments(config)
  const segments: Slice[] = wheel.pool.map((i) => all[i]).filter((s): s is WheelSegment => !!s).map((s) => ({ ...s, image: diskPicture(pictures, s) }))
  const pos = wheel.segment === null ? -1 : wheel.pool.indexOf(wheel.segment)
  const target = pos < 0 ? 0 : landingAngle(pos, wheel.spin, segments.length)
  const team = teams.find((t) => t.id === wheel.teamId)
  const seg = wheel.segment === null ? undefined : all[wheel.segment]
  const image = seg ? bigPicture(pictures, seg) : undefined
  // Le son d'une autre case (table à sons) ne touche pas à l'image.
  const [round, setRound] = useState(0)
  if (replay && replay.n !== round && (replay.case === undefined || replay.case === seg?.case)) setRound(replay.n)
  const shown = useFreshPicture(image, round)
  const startedAt = wheel.startedAt
  const spinMs = wheelSpinMs(config)
  const sound = seg ? wheelSoundSlot(seg.case) : null
  const fallback = seg ? wheelDefaultSound(seg.effect) : null
  const { texts } = config
  const culprit = pictures.coupable

  // Roue rangée ou relancée : sa musique s'éteint avec elle.
  useEffect(() => { if (leaving) stopCaseSound() }, [leaving])
  useEffect(() => stopCaseSound, [])

  useEffect(() => {
    if (startedAt === null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    // Son à l'arrêt seulement si on a vu la roue tourner (pas pour une télé rechargée après coup).
    let live = reduced && serverTime() - startedAt < 2000
    const frame = () => {
      const t = reduced ? 1 : (serverTime() - startedAt) / spinMs
      if (diskRef.current) diskRef.current.style.transform = `rotate(${target * wheelEase(t)}deg)`
      if (t < 1) {
        live = true
        raf = requestAnimationFrame(frame)
        return
      }
      setDone(true)
      if (live && sound) playCaseSound(sound, fallback)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [target, startedAt, spinMs, sound, fallback])

  const idle = startedAt === null
  return (
    <div className={`flex h-full w-full items-center gap-[3vh] px-[2.5vw] py-[2.5vh] ${leaving ? 'wheel-exit' : ''}`}>
      {/* La roue prend toute la place que la liste lui laisse. */}
      <div className="flex min-w-0 flex-1 items-center justify-center self-stretch" style={{ containerType: 'size' }}>
        <div className="wheel-enter relative aspect-square shrink-0" style={{ width: 'min(100cqw, 96cqh)' }}>
          <div aria-hidden className="absolute inset-[-4%] rounded-full bg-[radial-gradient(circle,rgba(241,201,91,0.45)_60%,transparent_71%)]" />
          <div ref={diskRef} className="relative h-full w-full will-change-transform">
            <Disk segments={segments} />
          </div>
          {/* Aiguille fixe en haut, la statuette du Dard d'Or au moyeu. */}
          <svg viewBox="0 0 40 46" className="absolute left-1/2 top-[-2%] h-[9%] -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" aria-hidden>
            <path d="M2 2 H38 L20 44 Z" fill="#e8c77a" stroke="#7a5a1e" strokeWidth={3} strokeLinejoin="round" />
          </svg>
          <div className="absolute left-1/2 top-1/2 h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-[0.6vh] border-[#e8c77a] bg-[radial-gradient(circle,#7a1526,#2B0710_75%)] shadow-[0_6px_18px_rgba(0,0,0,0.7)]">
            {statue ? null : <MonkeyHead className="absolute inset-[14%] h-[72%] w-[72%]" />}
            <TrophyScene className="absolute inset-x-[-6%] top-[-14%] h-[112%]" onReady={showStatue} />
          </div>
        </div>
      </div>

      {/* Largeur fixée par la liste, même cachée : la roue ne change pas de taille quand elle part. */}
      <div className="wheel-side flex min-w-[40vw] max-w-[52vw] shrink-0 flex-col gap-[1.6vh] text-center">
        {/* `w-0 min-w-full` : un nom long passe à la ligne au lieu d'élargir la colonne. */}
        <div className="flex w-0 min-w-full flex-col items-center gap-[1.2vh]">
          {config.title ? <p className="text-[2.4vh] leading-none tracking-[0.4em] text-gold-light">{config.title}</p> : null}
          {team ? <p className="text-[4.4vh] font-bold leading-tight"><TeamName team={team} /></p> : null}
          {idle ? (
            <p className="font-elegant text-[3.2vh] italic leading-none text-cream/85">{wheel.show ? texts.show : [wheel.calledBy && texts.calledBy ? `${texts.calledBy} ${wheel.calledBy}` : '', locked ? texts.idleLocked : texts.idle].filter(Boolean).join(' · ')}</p>
          ) : wheel.by ? (
            // Le coupable reste affiché jusqu'au bout, surtout si la case est mauvaise.
            <p className={`wheel-pop flex min-h-[7.6vh] max-w-full items-center gap-[1.6vh] rounded-full border-2 border-gold/70 bg-black/40 pl-[2.4vh] pr-[3vh] text-[2.8vh] text-cream ${culprit ? 'mt-[2.6vh]' : ''}`}>
              {culprit ? (
                // Entière : une tête détourée dépasse du cadre, comme si elle sortait de derrière.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={culprit} alt="" className="-mt-[2.8vh] h-[10.2vh] w-auto max-w-[14vh] shrink-0 self-end rounded-b-[1vh] object-contain object-bottom" />
              ) : <span aria-hidden className="shrink-0 text-[4.6vh] leading-none">😈</span>}
              {texts.culprit ? <span>{texts.culprit}</span> : null}
              <span className="min-w-0 break-words font-elegant text-[3.8vh] font-bold italic leading-tight text-gold-light">{wheel.by}</span>
            </p>
          ) : null}
        </div>
        <div className="relative">
          <div className={idle ? '' : 'invisible'}><Legend config={config} pool={wheel.pool} pictures={pictures} /></div>
          {idle ? null : (
            <div className="absolute inset-0 flex items-center justify-center">
              {!done || !seg ? (
                <p className="font-elegant text-[5vh] italic text-cream/80">{texts.spinning}</p>
              ) : (
                <div key={wheel.spin} className="wheel-pop flex w-full flex-col items-center gap-[1.4vh]">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shown} alt="" className="h-auto rounded-3xl ring-4 ring-gold" style={{ width: `min(96%, ${42 * pictureRatio(image)}vh)`, aspectRatio: pictureRatio(image) }} />
                  ) : (
                    <span className="text-[22vh] leading-none">{seg.emoji}</span>
                  )}
                  <p className="gold-text font-display text-balance text-[6.2vh] font-black leading-tight">{seg.label.replace(' !', '\u00a0!')}</p>
                  <p className="text-[3.2vh] leading-snug text-cream">{seg.detail}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
