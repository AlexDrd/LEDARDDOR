import type { TeamView } from '@/engine/snapshot'

export function rankTeams(teams: TeamView[]): TeamView[] {
  return [...teams].sort((a, b) => b.score - a.score)
}

export function Scoreboard({ teams, title = 'Scores' }: { teams: TeamView[]; title?: string }) {
  const ranked = rankTeams(teams)
  const max = Math.max(1, ...ranked.map((t) => t.score))
  return (
    <section className="flex w-full max-w-5xl flex-col gap-6">
      <h2 className="text-center text-7xl font-bold text-[#B8864B]">{title}</h2>
      <ol className="flex flex-col gap-5">
        {ranked.map((t, i) => (
          <li key={t.id} className="flex items-center gap-6">
            <span className="w-16 text-right text-6xl font-bold text-[#B8864B]">{i + 1}</span>
            <div className="relative flex-1 overflow-hidden rounded-2xl bg-white/10">
              <div
                className="absolute inset-y-0 left-0 transition-[width] duration-700"
                style={{ width: `${Math.max(4, (t.score / max) * 100)}%`, backgroundColor: t.color }}
              />
              <span className="relative block px-6 py-4 text-5xl font-bold text-white drop-shadow">{t.name}</span>
            </div>
            <span className="w-32 text-right text-7xl font-bold text-white">{t.score}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
