'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { TeamView } from '@/engine/snapshot'
import { CurtainSweep } from '@/components/GameIntro'
import { WheelTokens } from '@/components/Scoreboard'
import { TrophyScene } from '@/components/TrophyScene'
import { DEFAULT_WHEEL } from '@/lib/wheel'
import { intermissionRows, standingLine, type IntermissionRow } from '@/lib/intermission'
import { Confetti } from './Confetti'
import { GoldDust } from './GoldDust'

// Le rideau (3,2 s) est fermé vers 1,1 s et rouvert à 3,2 s : la scène se met en place derrière.
const HEADER_AT = 1.9
const TROPHY_AT = 2.3
const FIRST_ROW_AT = 3.0
const ROW_GAP = 0.75
const COUNT_MS = 1600

const MEDALS: Record<number, string> = {
  1: 'linear-gradient(160deg,#fff3c4 0%,#f1c95b 40%,#a87a2c 100%)',
  2: 'linear-gradient(160deg,#ffffff 0%,#d9dce2 40%,#8a8f98 100%)',
  3: 'linear-gradient(160deg,#ffd9b0 0%,#d0894f 45%,#7a4320 100%)',
}
const DIM_MEDAL = 'linear-gradient(160deg,#8a6a38 0%,#5c4320 100%)'
const ROMAN = ['I', 'II', 'III', 'IV']

const rise = (at: number): CSSProperties => ({ animationDelay: `${at}s` })

/**
 * Entracte « Pause Scores » : le rideau se ferme puis s'ouvre sur le classement,
 * la statuette du Dard d'Or et une pluie de confettis. Les équipes entrent du dernier au premier.
 * À monter avec `key={itemId}` : chaque pause rejoue la cérémonie.
 */
export function ScoresIntermission({ teams, spins, spinsTotal = DEFAULT_WHEEL.spins }: { teams: TeamView[]; spins?: Record<string, number>; spinsTotal?: number }) {
  const rows = intermissionRows(teams)
  return (
    <div className="flex h-full w-full justify-center">
      <CurtainSweep />
      <div className="curtain-content flex h-full w-full flex-col items-center gap-[2.5vh]">
        {/* Décor : poussière d'or et confettis derrière, halo de projecteur au-dessus de la scène */}
        <GoldDust count={110} />
        <Confetti />
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0"
          style={{ background: 'radial-gradient(ellipse 45% 70% at 24% 55%, rgba(241,201,91,0.22), transparent 70%), radial-gradient(ellipse 60% 40% at 50% 0%, rgba(255,243,196,0.12), transparent 70%)' }}
        />

        <header className="curtain-rise relative flex flex-col items-center gap-[1vh]" style={rise(HEADER_AT)}>
          <p className="font-elegant text-[3vh] italic text-gold-light">~ Entracte ~</p>
          <h2 className="gold-text text-center font-display text-[8.5vh] font-black leading-none">Le point sur les scores</h2>
          <div className="gold-rule w-[46vw]" />
        </header>

        <div className="relative flex min-h-0 w-full flex-1 items-center gap-[4vw]">
          <div className="curtain-rise relative flex h-full w-[34%] shrink-0 flex-col items-center justify-center" style={rise(TROPHY_AT)}>
            <div aria-hidden className="twinkle absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgba(241,201,91,0.35),transparent_65%)]" />
            <TrophyScene className="relative h-[60vh] w-full max-w-[52vh]" />
            <p className="relative -mt-[2vh] font-elegant text-[3.2vh] italic text-cream/85">Qui le soulèvera ce soir ?</p>
          </div>

          <ol className="flex min-w-0 flex-1 flex-col justify-center gap-[2.2vh]">
            {rows.map((row) => (
              <TeamPlaque key={row.team.id} row={row} rows={rows} used={spins ? (spins[row.team.id] ?? 0) : undefined} total={spinsTotal} />
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function TeamPlaque({ row, rows, used, total }: { row: IntermissionRow; rows: IntermissionRow[]; used?: number; total: number }) {
  const at = FIRST_ROW_AT + row.reveal * ROW_GAP
  const { team, rank, leader } = row
  const medal = MEDALS[rank] ?? DIM_MEDAL
  const max = Math.max(1, ...rows.map((r) => r.team.score))
  return (
    <li className="curtain-rise flex items-center gap-[1.6vw]" style={rise(at)}>
      <div className="flex h-[11vh] w-[11vh] shrink-0 items-center justify-center rounded-full p-[3px] shadow-[0_6px_18px_rgba(0,0,0,0.45)]" style={{ background: medal }}>
        <div className="flex h-full w-full items-center justify-center rounded-full bg-velvet/85">
          <span className="font-display text-[5vh] font-black" style={{ background: medal, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
            {ROMAN[rank - 1] ?? rank}
          </span>
        </div>
      </div>

      <div
        className={`relative flex min-w-0 flex-1 items-center gap-[1.5vw] overflow-hidden rounded-2xl border bg-black/45 py-[1.6vh] pl-[2.2vw] pr-[1.8vw] backdrop-blur-[2px] ${leader ? 'border-gold shadow-[0_0_40px_rgba(241,201,91,0.35)]' : 'border-gold/40'}`}
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-3" style={{ backgroundColor: team.color }} />
        <div className="flex min-w-0 flex-1 flex-col gap-[0.8vh]">
          <div className="flex items-center gap-[1vw]">
            <span className="min-w-0 break-words font-elegant text-[4.6vh] font-bold italic leading-tight text-cream">{team.name}</span>
            {leader ? <span aria-hidden className="shrink-0 text-[4vh] text-gold-light">✦</span> : null}
            {used !== undefined ? <WheelTokens used={used} total={total} /> : null}
          </div>
          <p className="text-[2.4vh] tracking-wide text-gold-light/85">{standingLine(row, rows)}</p>
          <div className="h-[1vh] w-full overflow-hidden rounded-full bg-black/40">
            <div
              className="intermission-gauge h-full rounded-full"
              style={{
                width: `${team.score > 0 ? Math.max(3, (team.score / max) * 100) : 0}%`,
                backgroundColor: team.color,
                boxShadow: `0 0 12px ${team.color}`,
                animationDelay: `${at}s`,
              }}
            />
          </div>
        </div>
        <div className="flex shrink-0 items-baseline gap-2">
          <CountUp value={team.score} delayMs={at * 1000} className="gold-text font-display text-[9vh] font-black leading-none tabular-nums" />
          <span className="text-[2.8vh] text-cream/60">pt{Math.abs(team.score) > 1 ? 's' : ''}</span>
        </div>
      </div>
    </li>
  )
}

/** Score qui monte jusqu'à sa valeur quand la plaque entre en scène ; une correction de score part de l'ancienne valeur. */
function CountUp({ value, delayMs, className }: { value: number; delayMs: number; className?: string }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  // Instant de la première montée, fixé une fois (un second passage de l'effet ne la décale pas).
  const startAt = useRef<number | null>(null)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    startAt.current ??= performance.now() + delayMs
    const wait = reduced ? 0 : Math.max(0, startAt.current - performance.now())
    const duration = reduced ? 1 : COUNT_MS
    let raf = 0
    const timer = setTimeout(() => {
      const t0 = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - t0) / duration)
        const v = Math.round(start + (value - start) * (1 - Math.pow(1 - t, 3)))
        setShown(v)
        from.current = v
        if (t < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, wait)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
    }
  }, [value, delayMs])

  return <span className={className}>{shown}</span>
}
