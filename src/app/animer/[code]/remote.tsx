'use client'

import { useCallback, useState } from 'react'
import { classifyError, HttpError } from '@/app/jouer/status'
import { useGameChannel } from '@/client/useGameChannel'
import { useTick } from '@/client/useTick'
import { useWakeLock } from '@/client/useWakeLock'
import { euro, lastGuesses, verdictArrow, verdictLabel, canSkipTurn } from '@/formats/juste-prix/view-logic'
import { Countdown } from '@/components/Countdown'
import { RemotePanel as DuelPanel, type DuelCommand } from '@/formats/duel/RemotePanel'
import type { HostSnapshot } from '@/engine/snapshot'
import { gameTopic, hostTopic } from '@/lib/topics'
import { Attempts } from './attempts'
import { canAccept, controlsFor, headerLabel, nextHint, voteProgress } from './remote-logic'
import { PlayersPanel } from './players-panel'
import { TeamControls } from './team-controls'
import { TeamsEditor } from './teams-editor'
import { textOn } from '@/lib/team-colors'

const shell = 'velvet-stage flex min-h-dvh flex-col text-cream'
const bigBtn =
  'flex min-h-20 flex-1 flex-col items-center justify-center rounded-2xl px-2 text-2xl font-bold disabled:opacity-40 active:scale-[0.98] active:brightness-90'

type Command =
  | { type: 'start' | 'next' | 'prev' | 'toggleScores' | 'end' }
  | { type: 'skipTurn'; deadline: number }
  | { type: 'acceptAttempt'; attemptId: string }
  | { type: 'assignPlayer'; playerId: string; teamId: string | null }
  | { type: 'autoAssign' }
  | { type: 'updateTeam'; teamId: string; name?: string; color?: string }
  | DuelCommand
  | { type: 'adjustScore'; teamId: string; points: number; reason: 'bonus' | 'correction' }

async function fetchHost(code: string): Promise<HostSnapshot> {
  const res = await fetch(`/api/host/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

export function Remote({ code }: { code: string }) {
  const [failed, setFailed] = useState<null | 'gone' | 'retry'>(null)
  const [hostChannel, setHostChannel] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Commande du duel en vol : la navigation est bloquée (un « Suivant » pourrait fermer la manche avant un jugement décisif).
  const [duelPending, setDuelPending] = useState(false)
  // Échéance déjà « passée » : le bouton reste bloqué tant que l'instantané ne montre pas une autre échéance.
  const [skippedDeadline, setSkippedDeadline] = useState<number | null>(null)

  const fetchSnapshot = useCallback(async () => {
    try {
      const s = await fetchHost(code)
      setFailed(null)
      setHostChannel(s.hostChannel)
      return s
    } catch (e) {
      setFailed(classifyError(e))
      throw e
    }
  }, [code])

  const refetch = useCallback(() => setRefreshKey((k) => k + 1), [])
  const snapshot = useGameChannel<HostSnapshot>({
    topic: gameTopic(code),
    fetchSnapshot,
    // Signal seulement : le contenu des diffusions n'est jamais lu.
    extraTopic: hostChannel ? { topic: hostTopic(hostChannel), onEvent: () => {} } : undefined,
    refreshKey,
    shouldRetry: (e) => classifyError(e) !== 'gone',
  })

  const round = snapshot?.current?.kind === 'question' ? snapshot.current.round : null
  // Le téléphone ne doit pas se mettre en veille pendant la soirée.
  useWakeLock()
  useTick(code, round?.status === 'open' ? (round.turn?.deadline ?? null) : null)

  /** Une requête à la fois par bouton (`key`) ; rechargement immédiat ensuite. */
  async function run(key: string, cmd: Command): Promise<boolean> {
    if (busy === key) return false
    setBusy(key)
    setError(null)
    try {
      const res = await fetch(`/api/host/games/${code}/action`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(cmd),
      })
      if (!res.ok) throw new HttpError(res.status)
      return true
    } catch {
      setError('Action impossible, réessayez.')
      return false
    } finally {
      setBusy(null)
      refetch()
    }
  }

  if (!snapshot) {
    return (
      <main className={`${shell} items-center justify-center gap-3 p-6 text-center`}>
        <h1 className="gold-text text-3xl font-black">LE DARD D&apos;OR</h1>
        <p className="text-xl">
          {failed === 'gone' ? 'Partie introuvable' : failed === 'retry' ? 'Connexion difficile…' : 'Chargement…'}
        </p>
      </main>
    )
  }

  const c = controlsFor(snapshot)
  const vote = voteProgress(snapshot)
  const hint = nextHint(snapshot)
  const tvUrl = typeof window === 'undefined' ? `/ecran/${snapshot.code}` : `${window.location.host}/ecran/${snapshot.code}`
  const start = () => {
    const left = snapshot.players.filter((p) => p.teamId === null).length
    if (left && !window.confirm(`${left} joueur${left > 1 ? 's' : ''} sans équipe ser${left > 1 ? 'ont répartis' : 'a placé'} au hasard. Lancer ?`)) return
    void run('start', { type: 'start' })
  }
  const navigate = (type: 'prev' | 'next') => {
    if (type === 'next' && hint?.endsGame && !window.confirm('C’était le dernier élément : terminer la partie ?')) return
    navigator.vibrate?.(15)
    void run(type, { type })
  }
  const end = () => {
    if (window.confirm('Terminer la partie ? Cette action est définitive.')) void run('end', { type: 'end' })
  }

  return (
    <main className={shell}>
      <header className="sticky top-0 z-10 flex flex-col gap-2 border-b border-gold/40 bg-velvet/95 p-4 shadow-lg">
        <p className="text-xs tracking-[0.3em] text-gold-light">SOIRÉE {snapshot.code}</p>
        <h1 className="text-xl font-bold text-cream">{headerLabel(snapshot)}</h1>
        <ul className="flex flex-wrap gap-2">
          {snapshot.teams.map((t) => (
            <li key={t.id} className="rounded-full px-3 py-1 text-base font-bold ring-1 ring-gold/70" style={{ backgroundColor: t.color, color: textOn(t.color) }}>
              {t.name} {t.score}
            </li>
          ))}
        </ul>
      </header>

      <div className="flex flex-1 flex-col gap-5 p-4">
        {snapshot.phase === 'lobby' ? (
          <section className="rounded-2xl bg-white/10 p-4 text-center">
            <p className="text-base text-cream/80">Sur la télé, ouvrez :</p>
            <p className="break-all text-2xl font-bold text-gold">{tvUrl}</p>
            <p className="mt-2 text-sm text-cream/70">Les joueurs rejoignent avec le QR code affiché à l&apos;écran.</p>
          </section>
        ) : null}
        {snapshot.phase === 'lobby' ? (
          <TeamsEditor
            teams={snapshot.teams}
            busy={busy}
            onUpdate={(teamId, patch) => void run(`team:${teamId}`, { type: 'updateTeam', teamId, ...patch })}
          />
        ) : null}
        <PlayersPanel
          players={snapshot.players}
          teams={snapshot.teams}
          lobby={snapshot.phase === 'lobby'}
          busy={busy}
          onAssign={(playerId, teamId) => void run(`assign:${playerId}`, { type: 'assignPlayer', playerId, teamId })}
          onAuto={() => void run('autoAssign', { type: 'autoAssign' })}
        />

        {snapshot.host && (snapshot.host.answer || snapshot.host.notes) ? (
          <section className="rounded-2xl border-2 border-gold bg-black/20 p-4">
            {snapshot.host.answer ? (
              <>
                <p className="text-sm text-cream/70">Réponse (privé)</p>
                <p className="whitespace-pre-line break-words text-3xl font-bold">{snapshot.host.answer}</p>
              </>
            ) : null}
            {snapshot.host.notes ? <p className="mt-2 whitespace-pre-line break-words text-base text-cream/80">{snapshot.host.notes}</p> : null}
          </section>
        ) : null}

        {vote ? (
          <section className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-4" aria-label="Vote des équipes">
            <Countdown deadline={snapshot.current?.round?.team?.deadline ?? null} className="text-3xl font-bold tabular-nums text-gold" />
            <p className="text-xl font-bold">{vote}</p>
          </section>
        ) : null}

        {round?.turn && canSkipTurn(round) ? (
          <section className="flex flex-col gap-3 rounded-2xl bg-white/10 p-4" aria-label="Tour par tour">
            <div className="flex items-center justify-between gap-3">
              <Countdown deadline={round.turn.deadline} className="text-3xl font-bold tabular-nums text-gold" />
              <p className="min-w-0 truncate text-xl font-bold">
                Au tour de {snapshot.teams.find((t) => t.id === round.turn?.teamId)?.name ?? '?'}
              </p>
            </div>
            <button
              type="button"
              disabled={busy === 'skipTurn' || round.turn.deadline === null || skippedDeadline === round.turn.deadline}
              onClick={() => {
                const dl = round.turn?.deadline
                if (dl === null || dl === undefined) return
                setSkippedDeadline(dl)
                // En cas d'échec, réactiver le bouton pour permettre de réessayer.
                void run('skipTurn', { type: 'skipTurn', deadline: dl }).then((ok) => { if (!ok) setSkippedDeadline(null) })
              }}
              className="min-h-16 rounded-2xl bg-gold text-xl font-bold text-velvet disabled:opacity-40 active:brightness-90"
            >
              Passer le tour
            </button>
            <ul className="flex flex-col gap-1">
              {lastGuesses(round.turn.history, 8).map((g, i) => (
                <li key={`${round.turn?.history.length}-${i}`} className="flex justify-between gap-2 text-base">
                  <span className="min-w-0 truncate font-bold">{snapshot.teams.find((t) => t.id === g.teamId)?.name ?? '?'}</span>
                  <span className="shrink-0 tabular-nums">{euro(g.value)} {verdictArrow(g.verdict)} {verdictLabel(g.verdict)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <DuelPanel key={snapshot.current?.itemId ?? 'none'} snapshot={snapshot} busy={busy} run={run} onPending={setDuelPending} />

        <button
          type="button"
          disabled={!c.canToggleScores || busy === 'toggleScores'}
          onClick={() => void run('toggleScores', { type: 'toggleScores' })}
          className="min-h-14 rounded-2xl border-2 border-gold text-lg font-bold disabled:opacity-40"
          aria-pressed={snapshot.overlay === 'scores'}
        >
          Scores à l&apos;écran : {snapshot.overlay === 'scores' ? 'oui' : 'non'}
        </button>

        <Attempts
          attempts={snapshot.attempts}
          teams={snapshot.teams}
          vote={!!snapshot.current?.round?.team}
          view={snapshot.current?.view ?? undefined}
          canAccept={(a) => canAccept(a, snapshot)}
          busy={busy}
          onAccept={(id) => void run(`accept:${id}`, { type: 'acceptAttempt', attemptId: id })}
        />

        {c.canAdjust ? (
          <TeamControls
            teams={snapshot.teams}
            busy={busy}
            onAdjust={(teamId, points, reason) => void run(`adj:${teamId}:${reason}:${points}`, { type: 'adjustScore', teamId, points, reason })}
          />
        ) : null}

        {snapshot.phase !== 'lobby' ? <p className="text-center text-sm text-cream/60">Écran télé : {tvUrl}</p> : null}

        {c.canEnd ? (
          <button type="button" onClick={end} disabled={busy === 'end'} className="min-h-12 rounded-2xl bg-red-900/60 text-base font-bold">
            Terminer la partie
          </button>
        ) : null}
      </div>

      <footer className="sticky bottom-0 flex flex-col gap-2 bg-velvet p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.4)]">
        {error ? <p role="alert" className="text-center text-base text-red-300">{error}</p> : null}
        <div className="flex gap-3">
          {c.canStart ? (
            <button type="button" disabled={busy === 'start'} onClick={start} className={`${bigBtn} gold-button`}>
              Lancer
            </button>
          ) : (
            <>
              <button type="button" disabled={!c.canPrev || busy === 'prev' || duelPending} onClick={() => navigate('prev')} className={`${bigBtn} basis-2/5 bg-white/15`}>
                ◀ Préc.
              </button>
              <button type="button" disabled={!c.canNext || busy === 'next' || duelPending} onClick={() => navigate('next')} className={`${bigBtn} basis-3/5 gold-button`}>
                <span>Suivant ▶</span>
                {hint ? <span className="w-full truncate text-sm font-semibold opacity-80">{hint.text}</span> : null}
              </button>
            </>
          )}
        </div>
      </footer>
    </main>
  )
}
