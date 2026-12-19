import type { HostSnapshot } from '@/engine/snapshot'

/** Salon d'attente : le quiz qui va être joué, et combien de questions par jeu (pour s'apercevoir à temps d'un mauvais choix). */
export function QuizCard({ snapshot }: { snapshot: Pick<HostSnapshot, 'quizTitle' | 'outline'> }) {
  // Un même jeu revient souvent entre les autres : une seule ligne par jeu.
  const counts = new Map<string, number>()
  for (const g of snapshot.outline) if (g.items.length) counts.set(g.title, (counts.get(g.title) ?? 0) + g.items.length)
  const games = [...counts]
  const questions = games.reduce((n, [, count]) => n + count, 0)
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-gold/30 bg-black/25 p-4 text-center" aria-label="Quiz de la soirée">
      <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">QUIZ DE LA SOIRÉE</p>
      <p className="break-words font-display text-2xl font-bold text-cream">{snapshot.quizTitle ?? 'Quiz sans nom'}</p>
      {questions === 0 ? (
        <p className="font-bold text-red-300">Ce quiz n’a aucune question.</p>
      ) : (
        <details>
          <summary className="cursor-pointer text-sm text-cream/80 underline underline-offset-4">
            {questions} question{questions > 1 ? 's' : ''} · {games.length} {games.length > 1 ? 'jeux' : 'jeu'}
          </summary>
          <ul className="mt-3 flex flex-col gap-1 text-left text-sm">
            {games.map(([title, count]) => (
              <li key={title} className="flex justify-between gap-3 rounded-lg bg-black/25 px-3 py-2">
                <span className="min-w-0 break-words">{title}</span>
                <span className="shrink-0 tabular-nums text-cream/60">{count} question{count > 1 ? 's' : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
