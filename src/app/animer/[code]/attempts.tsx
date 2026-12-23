import type { HostAttempt, TeamView } from '@/engine/snapshot'
import type { PublicItemView } from '@/formats/types'
import { formatVote, latestPerTeam, newestFirst } from './remote-logic'

/** Au-delà, la liste défile dans son cadre : la suite de la télécommande reste à portée. */
const ROWS_BEFORE_SCROLL = 10

interface RowProps {
  a: HostAttempt
  teams: TeamView[]
  vote: boolean
  view?: PublicItemView
  /** Bonne réponse : la ligne passe au vert. */
  good: boolean
  canAccept: boolean
  busy: string | null
  onAccept: (attemptId: string) => void
  big?: boolean
}

function Row({ a, teams, vote, view, good, canAccept, busy, onAccept, big = false }: RowProps) {
  const team = teams.find((t) => t.id === a.teamId)
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border p-3 ${good ? 'border-emerald-300/70 bg-emerald-700/45' : 'border-gold/20 bg-black/25'}`}
      style={{ borderLeft: `8px solid ${team?.color ?? '#888'}` }}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-cream/70">{a.nickname} · {team?.name ?? '?'}</p>
        {vote
          ? <p className={`line-clamp-2 break-words font-bold ${big ? 'text-2xl' : 'text-lg'}`}>Vote : {formatVote(view, a.text)}</p>
          : <p className={`break-words font-bold ${big ? 'text-3xl' : 'text-lg'}`}>{a.text}</p>}
      </div>
      {vote ? (good ? <span aria-label="Bonne réponse" className="text-2xl">✅</span> : null) : (
        <span aria-label={a.accepted ? 'Bonne réponse' : 'Mauvaise réponse'} className="text-2xl">{a.accepted ? '✅' : '❌'}</span>
      )}
      {canAccept ? (
        <button
          type="button"
          disabled={busy === `accept:${a.id}`}
          onClick={() => onAccept(a.id)}
          className="gold-button min-h-12 rounded-full px-4 font-bold disabled:opacity-40"
        >
          Valider
        </button>
      ) : null}
    </div>
  )
}

interface ListProps {
  attempts: HostAttempt[]
  teams: TeamView[]
  /** manche équipe : les tentatives sont des votes, pas des réponses fausses */
  vote?: boolean
  /** question en cours : libellé lisible des votes (noms au lieu d'identifiants) */
  view?: PublicItemView
  /** Vote dévoilé : les équipes qui ont bon. */
  goodTeams?: ReadonlySet<string>
  canAccept: (a: HostAttempt) => boolean
  busy: string | null
  onAccept: (attemptId: string) => void
}

/** Juste sous la réponse : la dernière proposition reçue, en grand, à valider d'un pouce. */
export function LastProposal({ attempts, teams, vote = false, view, goodTeams, canAccept, busy, onAccept }: ListProps) {
  const last = newestFirst(attempts)[0]
  if (!last) return null
  return (
    <section aria-label="Dernière proposition" className="flex flex-col gap-1">
      <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">DERNIÈRE PROPOSITION</p>
      <Row a={last} teams={teams} vote={vote} view={view} good={last.accepted || !!goodTeams?.has(last.teamId)} canAccept={canAccept(last)} busy={busy} onAccept={onAccept} big />
    </section>
  )
}

export function Attempts({ attempts, teams, vote = false, view, goodTeams, canAccept, busy, onAccept }: ListProps) {
  if (attempts.length === 0) return null
  const list = vote ? latestPerTeam(attempts) : newestFirst(attempts)
  return (
    <section className="flex flex-col gap-2" aria-label="Réponses des invités">
      <h2 className="font-display text-lg font-bold tracking-[0.1em] text-gold-light">RÉPONSES DES INVITÉS <span className="font-sans text-sm font-normal text-cream/60">({list.length})</span></h2>
      <ul className={`flex flex-col gap-2 ${list.length > ROWS_BEFORE_SCROLL ? 'max-h-[min(70vh,46rem)] overflow-y-auto overscroll-contain rounded-xl pr-1' : ''}`}>
        {list.map((a) => (
          <li key={a.id}>
            <Row a={a} teams={teams} vote={vote} view={view} good={a.accepted || !!goodTeams?.has(a.teamId)} canAccept={canAccept(a)} busy={busy} onAccept={onAccept} />
          </li>
        ))}
      </ul>
    </section>
  )
}
