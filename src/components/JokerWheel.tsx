'use client'

import { useEffect, useRef, useState } from 'react'
import { serverTime } from '@/client/clock'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { TeamName } from '@/components/TeamName'
import { WHEEL_SEGMENTS, WHEEL_SPIN_MS, landingAngle, wheelEase, wheelLegend, type WheelSegment } from '@/lib/wheel'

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
                <image href={s.image} x={-12} y={-99} width={24} height={24} preserveAspectRatio="xMidYMid slice" clipPath="circle(50%)" />
              ) : (
                <text y={-86} textAnchor="middle" dominantBaseline="middle" fontSize={14}>{s.emoji}</text>
              )}
              <text
                transform="translate(0 -76) rotate(90)"
                fill={fg}
                fontSize={7.6}
                fontWeight={800}
                dominantBaseline="middle"
                style={{ fontFamily: 'var(--font-sans), system-ui, sans-serif' }}
              >
                {s.short}
              </text>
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

const TONE_DOT: Record<WheelSegment['tone'], string> = { bonus: 'text-emerald-300', neutral: 'text-cream/60', malus: 'text-red-300' }

/** Ce qu'il y a sur la roue, à lire avant de la lancer. */
function Legend({ pool }: { pool: number[] }) {
  const rows = wheelLegend(pool)
  return (
    <ul className="flex w-full max-w-[44rem] flex-col gap-1.5 text-left" aria-label="Cases de la roue">
      {rows.map(({ segment: s, count }) => (
        <li key={s.label} className="flex items-baseline gap-3 rounded-xl bg-black/25 px-4 py-1.5">
          <span className="w-10 shrink-0 text-center text-3xl leading-none">{s.emoji}</span>
          <span className={`shrink-0 text-2xl font-bold ${TONE_DOT[s.tone]}`}>{s.label}{count > 1 ? ` ×${count}` : ''}</span>
          <span className="min-w-0 truncate text-xl text-cream/75">{s.detail}</span>
        </li>
      ))}
    </ul>
  )
}

export interface WheelView { spin: number; teamId: string; pool: number[]; segment: number | null; startedAt: number | null }

/**
 * Roue des jokers plein écran sur la télé : d'abord affichée, immobile ; elle tourne quand l'animateur la lance.
 * La rotation dépend de l'heure serveur du lancement : une télé rechargée en cours de route reprend au bon endroit
 * et s'arrête sur la même case. À monter avec `key={wheel.spin}` (chaque roue repart d'un état neuf).
 */
export function JokerWheel({ wheel, teams, leaving = false }: {
  wheel: WheelView
  teams: { id: string; name: string; color: string }[]
  /** Disparition en cours (la roue vient d'être rangée). */
  leaving?: boolean
}) {
  const diskRef = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)
  const segments = wheel.pool.map((i) => WHEEL_SEGMENTS[i]).filter((s): s is WheelSegment => !!s)
  const pos = wheel.segment === null ? -1 : wheel.pool.indexOf(wheel.segment)
  const target = pos < 0 ? 0 : landingAngle(pos, wheel.spin, segments.length)
  const team = teams.find((t) => t.id === wheel.teamId)
  const seg = wheel.segment === null ? undefined : WHEEL_SEGMENTS[wheel.segment]
  const startedAt = wheel.startedAt

  useEffect(() => {
    if (startedAt === null) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const frame = () => {
      const t = reduced ? 1 : (serverTime() - startedAt) / WHEEL_SPIN_MS
      if (diskRef.current) diskRef.current.style.transform = `rotate(${target * wheelEase(t)}deg)`
      if (t >= 1) setDone(true)
      else raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [target, startedAt])

  return (
    <div className={`flex h-full w-full items-center justify-center gap-[4vw] px-[5vw] py-[4vh] ${leaving ? 'wheel-exit' : ''}`}>
      <div className="wheel-enter relative aspect-square shrink-0" style={{ height: 'min(84vh, 50vw)' }}>
        <div ref={diskRef} className="h-full w-full will-change-transform">
          <Disk segments={segments} />
        </div>
        {/* Aiguille fixe en haut, le singe au moyeu. */}
        <svg viewBox="0 0 40 46" className="absolute left-1/2 top-[-3%] h-[10%] -translate-x-1/2 drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" aria-hidden>
          <path d="M2 2 H38 L20 44 Z" fill="#e8c77a" stroke="#7a5a1e" strokeWidth={3} strokeLinejoin="round" />
        </svg>
        <MonkeyHead className="absolute left-1/2 top-1/2 h-[20%] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" />
      </div>

      <div className="wheel-side flex min-w-0 flex-1 flex-col items-center gap-5 text-center">
        <p className="text-2xl tracking-[0.4em] text-gold-light">ROUE DES JOKERS</p>
        {team ? <p className="text-5xl font-bold"><TeamName team={team} /></p> : null}
        {startedAt === null ? (
          <>
            <p className="font-elegant text-4xl italic text-cream/85">Prête à tourner…</p>
            <Legend pool={wheel.pool} />
          </>
        ) : !done || !seg ? (
          <p className="font-elegant text-5xl italic text-cream/80">La roue tourne…</p>
        ) : (
          <div key={wheel.spin} className="wheel-pop flex flex-col items-center gap-3">
            {seg.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={seg.image} alt="" className="h-[28vh] w-auto rounded-3xl object-contain ring-4 ring-gold" />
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
