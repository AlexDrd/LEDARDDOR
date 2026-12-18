'use client'

import { useEffect, useRef, useState } from 'react'
import { playAmbiance, useAmbiancePictures } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { TeamName } from '@/components/TeamName'
import { wheelSlot } from '@/lib/ambiance'
import { WHEEL_SEGMENTS, WHEEL_SPIN_MS, landingAngle, wheelEase, wheelLegend, wheelSound, type WheelSegment } from '@/lib/wheel'

const R = 100
const BULBS = 22

/** Couleurs foraines : rouge et or en alternance pour les bonus, crème pour le neutre, noir pour les malus. */
function fillOf(s: WheelSegment, i: number): { bg: string; fg: string } {
  if (s.tone === 'malus') return { bg: '#16070b', fg: '#F4E6CC' }
  if (s.tone === 'neutral') return { bg: '#F4E6CC', fg: '#2B0710' }
  return i % 2 === 0 ? { bg: '#B3203A', fg: '#FFF4DC' } : { bg: '#D9AE52', fg: '#2B0710' }
}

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

/** Libellé écrit vers le moyeu : aussi gros que possible sans passer dessous (lettre ≈ 0,62 em). */
function labelSize(text: string, room: number): number {
  return Math.min(7.6, Math.round((room / (text.length * 0.62)) * 10) / 10)
}

/** Le disque seul (sans rotation) : cases, textes, mèmes éventuels, anneau d'ampoules. */
function Disk({ segments }: { segments: WheelSegment[] }) {
  const n = segments.length
  const slice = 360 / n
  return (
    <svg viewBox="-112 -112 224 224" className="h-full w-full" aria-hidden>
      <circle r={110} fill="#7a5a1e" />
      <circle r={106} fill="#e8c77a" />
      {segments.map((s, i) => {
        const { bg, fg } = fillOf(s, i)
        const mid = (i + 0.5) * slice
        return (
          <g key={s.id}>
            <path d={slicePath(i, n)} fill={bg} stroke="#7a5a1e" strokeWidth={0.8} />
            <g transform={`rotate(${mid})`}>
              {s.image ? (
                <>
                  <circle cy={-81} r={17.2} fill="#e8c77a" />
                  <image href={s.image} x={-16} y={-97} width={32} height={32} preserveAspectRatio="xMidYMid slice" style={{ clipPath: 'circle(50%)' }} />
                </>
              ) : (
                <text y={-86} textAnchor="middle" dominantBaseline="middle" fontSize={14}>{s.emoji}</text>
              )}
              {s.short.split('\n').map((line, k, lines) => (
                <text
                  key={line}
                  // Deux lignes : la première au-dessus de l'axe de la case, la seconde en dessous.
                  transform={`translate(0 ${s.image ? -62 : -76}) rotate(90) translate(0 ${(k - (lines.length - 1) / 2) * 6.4})`}
                  fill={fg}
                  fontSize={labelSize(line, s.image ? 38 : 52)}
                  fontWeight={800}
                  dominantBaseline="middle"
                  style={{ fontFamily: 'var(--font-sans), system-ui, sans-serif' }}
                >
                  {line}
                </text>
              ))}
            </g>
          </g>
        )
      })}
      {Array.from({ length: BULBS }, (_, k) => {
        const [x, y] = polar((k * 360) / BULBS, 108)
        return <circle key={k} cx={x} cy={y} r={2.6} fill="#fff6d6" className="twinkle" style={{ animationDelay: `${(k % 2) * 1.2}s` }} />
      })}
      <circle r={22} fill="#2B0710" stroke="#e8c77a" strokeWidth={3} />
    </svg>
  )
}

/** Image d'une case ; « Singe d'Or » sans image à elle reprend le singe gêné de l'organisateur. */
function pictureOf(pictures: ReturnType<typeof useAmbiancePictures>, s: WheelSegment): string | undefined {
  return pictures[wheelSlot(s)] ?? (s.id === 'singe' ? pictures.singe : undefined)
}

const TONE_DOT: Record<WheelSegment['tone'], string> = { bonus: 'text-emerald-300', neutral: 'text-cream/60', malus: 'text-red-300' }

/** Ce qu'il y a sur la roue, à lire avant de la lancer. */
function Legend({ pool, pictures }: { pool: number[]; pictures: ReturnType<typeof useAmbiancePictures> }) {
  const rows = wheelLegend(pool).map((r) => ({ ...r, segment: { ...r.segment, image: pictureOf(pictures, r.segment) } }))
  return (
    <ul className="flex w-full flex-col gap-[0.6vh] text-left" aria-label="Cases de la roue">
      {rows.map(({ segment: s, count }) => (
        <li key={s.label} className="flex h-[6vh] items-center gap-[0.9vw] rounded-xl bg-black/35 px-[0.8vw]">
          <span className="flex h-[5.4vh] w-[5.4vh] shrink-0 items-center justify-center text-[4.2vh] leading-none">
            {s.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.image} alt="" className="h-full w-full rounded-full object-cover ring-2 ring-gold" />
            ) : s.emoji}
          </span>
          <span className={`shrink-0 text-[3.5vh] font-bold leading-none ${TONE_DOT[s.tone]}`}>{s.label}{count > 1 ? ` ×${count}` : ''}</span>
          <span className="min-w-0 text-[2.4vh] leading-tight text-cream/85">{s.detail}</span>
        </li>
      ))}
    </ul>
  )
}

export interface WheelView { spin: number; teamId: string; pool: number[]; segment: number | null; startedAt: number | null; by?: string; calledBy?: string }

/**
 * Roue des jokers plein écran sur la télé : d'abord affichée, immobile ; elle tourne quand l'animateur la lance.
 * La rotation dépend de l'heure serveur du lancement : une télé rechargée en cours de route reprend au bon endroit
 * et s'arrête sur la même case. À monter avec `key={wheel.spin}` (chaque roue repart d'un état neuf).
 */
export function JokerWheel({ wheel, teams, leaving = false, locked = false }: {
  wheel: WheelView
  teams: { id: string; name: string; color: string }[]
  /** Disparition en cours (la roue vient d'être rangée). */
  leaving?: boolean
  /** Téléphones bloqués : c'est l'animateur qui lance. */
  locked?: boolean
}) {
  const diskRef = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)
  // Mèmes et visages choisis par l'organisateur, à la place des emojis.
  const pictures = useAmbiancePictures()
  const segments = wheel.pool.map((i) => WHEEL_SEGMENTS[i]).filter((s): s is WheelSegment => !!s).map((s) => ({ ...s, image: pictureOf(pictures, s) }))
  const pos = wheel.segment === null ? -1 : wheel.pool.indexOf(wheel.segment)
  const target = pos < 0 ? 0 : landingAngle(pos, wheel.spin, segments.length)
  const team = teams.find((t) => t.id === wheel.teamId)
  const seg = wheel.segment === null ? undefined : WHEEL_SEGMENTS[wheel.segment]
  const image = seg ? pictureOf(pictures, seg) : undefined
  const startedAt = wheel.startedAt

  useEffect(() => {
    if (startedAt === null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    // Son à l'arrêt seulement si on a vu la roue tourner (pas pour une télé rechargée après coup).
    let live = reduced && serverTime() - startedAt < 2000
    const frame = () => {
      const t = reduced ? 1 : (serverTime() - startedAt) / WHEEL_SPIN_MS
      if (diskRef.current) diskRef.current.style.transform = `rotate(${target * wheelEase(t)}deg)`
      if (t < 1) {
        live = true
        raf = requestAnimationFrame(frame)
        return
      }
      setDone(true)
      const sound = live && seg ? wheelSound(seg) : null
      if (sound) playAmbiance(sound)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [target, startedAt, seg])

  return (
    <div className={`flex h-full w-full items-center justify-center gap-[2.5vw] px-[3.5vw] py-[3vh] ${leaving ? 'wheel-exit' : ''}`}>
      <div className="wheel-enter relative aspect-square shrink-0" style={{ height: 'min(80vh, 45vw)' }}>
        <div ref={diskRef} className="h-full w-full will-change-transform">
          <Disk segments={segments} />
        </div>
        {/* Aiguille fixe en haut, le singe au moyeu. */}
        <svg viewBox="0 0 40 46" className="absolute left-1/2 top-[-3%] h-[10%] -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" aria-hidden>
          <path d="M2 2 H38 L20 44 Z" fill="#e8c77a" stroke="#7a5a1e" strokeWidth={3} strokeLinejoin="round" />
        </svg>
        {pictures.singe ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pictures.singe} alt="" className="absolute left-1/2 top-1/2 h-[20%] w-[20%] -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#e8c77a] object-cover shadow-[0_6px_14px_rgba(0,0,0,0.6)]" />
        ) : (
          <MonkeyHead className="absolute left-1/2 top-1/2 h-[20%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" />
        )}
      </div>

      <div className="wheel-side flex min-w-0 flex-1 flex-col items-center gap-[1.4vh] text-center">
        <p className="text-[2.4vh] leading-none tracking-[0.4em] text-gold-light">ROUE DES JOKERS</p>
        {team ? <p className="text-[4.6vh] font-bold leading-tight"><TeamName team={team} /></p> : null}
        {/* Le coupable reste affiché jusqu'au bout, surtout si la case est mauvaise. */}
        {startedAt !== null && wheel.by ? (
          <p className="wheel-pop max-w-full rounded-full border-2 border-gold/70 bg-black/40 px-8 py-2 text-3xl text-cream">
            😈 Le coquin qui a lancé : <span className="break-words font-elegant text-4xl font-bold italic text-gold-light">{wheel.by}</span>
          </p>
        ) : null}
        {startedAt === null ? (
          <>
            <p className="font-elegant text-[3.6vh] italic leading-none text-cream/85">{wheel.calledBy ? `Invoquée par ${wheel.calledBy} · ` : ''}{locked ? 'prête à tourner…' : 'à vos téléphones !'}</p>
            <Legend pool={wheel.pool} pictures={pictures} />
          </>
        ) : !done || !seg ? (
          <p className="font-elegant text-5xl italic text-cream/80">La roue tourne…</p>
        ) : (
          <div key={wheel.spin} className="wheel-pop flex flex-col items-center gap-3">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="h-[40vh] w-auto max-w-full rounded-3xl object-contain ring-4 ring-gold" />
            ) : (
              <span className="text-[9rem] leading-none">{seg.emoji}</span>
            )}
            <p className="gold-text font-display text-7xl font-black leading-tight">{seg.label}</p>
            <p className="text-3xl leading-snug text-cream">{seg.detail}</p>
          </div>
        )}
      </div>
    </div>
  )
}
