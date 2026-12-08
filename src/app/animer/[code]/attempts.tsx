import type { HostAttempt, TeamView } from '@/engine/snapshot'
import type { PublicItemView } from '@/formats/types'
import { formatVote, latestPerTeam, newestFirst } from './remote-logic'

export function Attempts({
  attempts, teams, vote = false, view, canAccept, busy, onAccept,
}: {
  attempts: HostAttempt[]
  teams: TeamView[]
  /** manche équipe : les tentatives sont des votes, pas des réponses fausses */
  vote?: boolean
  /** question en cours : libellé lisible des votes (noms au lieu d'identifiants) */
  view?: PublicItemView
  canAccept: (a: HostAttempt) => boolean
  busy: string | null
  onAccept: (attemptId: string) => void
}) {
  if (attempts.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-bold tracking-[0.1em] text-gold-light">TENTATIVES</h2>
      <ul className="flex flex-col gap-2">
        {(vote ? latestPerTeam(attempts) : newestFirst(attempts)).map((a) => {
          const team = teams.find((t) => t.id === a.teamId)
          return (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-gold/20 bg-black/25 p-3" style={{ borderLeft: `8px solid ${team?.color ?? '#888'}` }}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-cream/70">{a.nickname} · {team?.name ?? '?'}</p>
                {vote
                  ? <p className="line-clamp-2 break-words text-lg font-bold">Vote : {formatVote(view, a.text)}</p>
                  : <p className="break-words text-lg font-bold">{a.text}</p>}
              </div>
              {vote ? null : (
                <span aria-label={a.accepted ? 'Bonne réponse' : 'Mauvaise réponse'} className="text-2xl">{a.accepted ? '✅' : '❌'}</span>
              )}
              {canAccept(a) ? (
                <button
                  type="button"
                  disabled={busy === `accept:${a.id}`}
                  onClick={() => onAccept(a.id)}
                  className="gold-button min-h-12 rounded-full px-4 font-bold disabled:opacity-40"
                >
                  Valider
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
