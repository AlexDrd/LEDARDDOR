import type { CSSProperties } from 'react'
import type { TeamView } from '@/engine/snapshot'
import { DEFAULT_WHEEL } from '@/lib/wheel'

export function rankTeams(teams: TeamView[]): TeamView[] {
  return [...teams].sort((a, b) => b.score - a.score)
}

/** Rang avec ex æquo : 1 + nombre d'équipes strictement devant. */
export function rankOf(teams: TeamView[], score: number): number {
  return 1 + teams.filter((t) => t.score > score).length
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

/** Médaille selon le rang : or, argent, bronze, puis or terni. */
const MEDALS: Record<number, string> = {
  1: 'linear-gradient(160deg,#fff3c4 0%,#f1c95b 40%,#a87a2c 100%)',
  2: 'linear-gradient(160deg,#ffffff 0%,#d9dce2 40%,#8a8f98 100%)',
  3: 'linear-gradient(160deg,#ffd9b0 0%,#d0894f 45%,#7a4320 100%)',
}
const DIM_MEDAL = 'linear-gradient(160deg,#8a6a38 0%,#5c4320 100%)'

/** Jetons de roue : un par tour restant (les tours utilisés restent en creux) ; `compact` : un seul jeton et le nombre. */
export function WheelTokens({ used, total, compact = false }: { used: number; total: number; compact?: boolean }) {
  const left = Math.max(0, total - used)
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1.5" aria-label={`${left} tour${left > 1 ? 's' : ''} de roue restant${left > 1 ? 's' : ''}`}>
      {compact || total > 4 ? (
        <span aria-hidden className={`whitespace-nowrap text-4xl ${left > 0 ? '' : 'opacity-25 grayscale'}`}>🎡 <b className="text-3xl">×{left}</b></span>
      ) : Array.from({ length: total }, (_, k) => (
        <span key={k} aria-hidden className={`text-4xl transition duration-500 ${k < left ? '' : 'scale-75 opacity-25 grayscale'}`}>🎡</span>
      ))}
    </span>
  )
}

/** Tableau d'honneur : plaques de cérémonie, médaille au rang, liseré et jauge à la couleur de l'équipe. */
/** `spins` : tours de roue des jokers déjà utilisés par équipe (absent : pas de jetons affichés) ; `spinsTotal` : tours accordés ; `compact` : jetons regroupés, plus de place au nom. */
export function Scoreboard({ teams, title = 'Tableau d’honneur', spins, spinsTotal = DEFAULT_WHEEL.spins, compact }: { teams: TeamView[]; title?: string; spins?: Record<string, number>; spinsTotal?: number; compact?: boolean }) {
  const ranked = rankTeams(teams)
  const max = Math.max(1, ...ranked.map((t) => t.score))
  return (
    <section className="flex w-full max-w-5xl flex-col gap-10">
      <div className="flex flex-col items-center gap-3">
        <p className="text-2xl tracking-[0.4em] text-gold-light">CÉRÉMONIE DU DARD D&apos;OR</p>
        <h2 className="gold-text text-center font-display text-7xl font-black">{title}</h2>
        <div className="gold-rule w-2/3" />
      </div>
      <ol className="flex flex-col gap-6">
        {ranked.map((t, i) => {
          const rank = rankOf(ranked, t.score)
          const leader = rank === 1 && t.score > 0
          return (
            <li
              key={t.id}
              className="tv-fade-in flex items-center gap-6"
              style={{ animationDelay: `${0.15 + i * 0.18}s` } as CSSProperties}
            >
              {/* Médaille */}
              <div
                className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full p-[3px] shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
                style={{ background: MEDALS[rank] ?? DIM_MEDAL }}
              >
                <div className="flex h-full w-full items-center justify-center rounded-full bg-velvet/85">
                  <span className="font-display text-4xl font-black" style={{ background: MEDALS[rank] ?? DIM_MEDAL, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
                    {ROMAN[rank - 1] ?? rank}
                  </span>
                </div>
              </div>

              {/* Plaque */}
              <div
                className={`relative flex min-w-0 flex-1 items-center gap-6 overflow-hidden rounded-2xl border bg-black/35 py-4 pl-9 pr-8 ${leader ? 'border-gold shadow-[0_0_30px_rgba(201,162,75,0.25)]' : 'border-gold/40'}`}
              >
                <span aria-hidden className="absolute inset-y-0 left-0 w-3" style={{ backgroundColor: t.color }} />
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex items-center gap-4">
                    <span aria-hidden className="h-5 w-5 shrink-0 rounded-full ring-2 ring-gold/80" style={{ backgroundColor: t.color }} />
                    <span className="min-w-0 break-words font-elegant text-[min(3rem,2.6vw)] font-bold italic leading-[1.1] text-cream">{t.name}</span>
                    {leader ? <span aria-hidden className="shrink-0 text-4xl text-gold-light">✦</span> : null}
                    {spins ? <WheelTokens used={spins[t.id] ?? 0} total={spinsTotal} compact={compact} /> : null}
                  </div>
                  {/* Jauge */}
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/40">
                    <div
                      className="h-full rounded-full transition-[width] duration-700"
                      style={{ width: `${t.score > 0 ? Math.max(3, (t.score / max) * 100) : 0}%`, backgroundColor: t.color, boxShadow: `0 0 12px ${t.color}` }}
                    />
                  </div>
                </div>
                <div className="flex shrink-0 items-baseline gap-2">
                  <span className="gold-text font-display text-7xl font-black tabular-nums">{t.score}</span>
                  <span className="text-2xl text-cream/60">pt{Math.abs(t.score) > 1 ? 's' : ''}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
