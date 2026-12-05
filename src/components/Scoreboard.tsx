import type { TeamView } from '@/engine/snapshot'
import { textOn } from '@/lib/team-colors'

export function rankTeams(teams: TeamView[]): TeamView[] {
  return [...teams].sort((a, b) => b.score - a.score)
}

/** Tableau d'honneur : rang en or, barre à la couleur de l'équipe, liseré doré. */
export function Scoreboard({ teams, title = 'Tableau d’honneur' }: { teams: TeamView[]; title?: string }) {
  const ranked = rankTeams(teams)
  const max = Math.max(1, ...ranked.map((t) => t.score))
  return (
    <section className="flex w-full max-w-5xl flex-col gap-8">
      <div className="flex flex-col items-center gap-4">
        <h2 className="gold-text text-center font-display text-7xl font-black">{title}</h2>
        <div className="gold-rule w-2/3" />
      </div>
      <ol className="flex flex-col gap-5">
        {ranked.map((t, i) => (
          <li key={t.id} className="flex items-center gap-6">
            <span className="gold-text w-20 text-right font-display text-6xl font-black">{i + 1}</span>
            <div className="relative flex-1 overflow-hidden rounded-2xl bg-black/30 shadow-[0_0_0_2px_#C9A24B]">
              <div
                className="absolute inset-y-0 left-0 transition-[width] duration-700"
                style={{ width: `${Math.max(4, (t.score / max) * 100)}%`, backgroundColor: t.color }}
              />
              <span
                className="relative block truncate px-6 py-4 font-elegant text-5xl font-bold italic"
                style={{ color: t.score / max > 0.5 ? textOn(t.color) : '#F4E6CC' }}
              >
                {t.name}
              </span>
            </div>
            <span className="w-32 text-right font-display text-7xl font-black text-cream">{t.score}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
