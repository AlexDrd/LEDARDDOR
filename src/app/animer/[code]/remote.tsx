'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { classifyError, HttpError } from '@/app/jouer/status'
import { useGameChannel } from '@/client/useGameChannel'
import { useTick } from '@/client/useTick'
import { useWakeLock } from '@/client/useWakeLock'
import { euro, lastGuesses, verdictArrow, verdictLabel, canSkipTurn } from '@/formats/juste-prix/view-logic'
import { Countdown, useRemaining } from '@/components/Countdown'
import { CalcPhonesSwitch, RemotePanel as DuelPanel, type DuelCommand } from '@/formats/duel/RemotePanel'
import type { AttemptRow, HostSnapshot } from '@/engine/snapshot'
import { gameTopic, hostTopic } from '@/lib/topics'
import { DEFAULT_WHEEL, wheelSpinMs } from '@/lib/wheel'
import { Attempts, LastProposal } from './attempts'
import { canAccept, controlsFor, headerLabel, nextHint, voteProgress } from './remote-logic'
import { AmbiancePanel, CryControls, type AmbianceCommand } from './ambiance-panel'
import { WheelPanel, WheelReplay, type WheelCommand } from './wheel-panel'
import { MemoAuto, type MemoCommand } from './memo-auto'
import { OutlinePanel, type GoToCommand } from './outline-panel'
import { InviteButton } from '@/components/InviteButton'
import { CastButton } from '@/components/CastButton'
import { OrganizerMenu } from '@/components/OrganizerMenu'
import { NextGamePanel } from './next-game-panel'
import { PlayersPanel } from './players-panel'
import { QuizCard } from './quiz-card'
import { TeamControls } from './team-controls'
import { TeamsEditor } from './teams-editor'
import { textOn } from '@/lib/team-colors'
import { announcement } from '@/formats/intros'
import { MonkeyHead } from '@/components/theme/MonkeyHead'

const AUTO_REVEAL_HOLD_MS = 1500
const shell = 'velvet-stage flex min-h-dvh flex-col text-cream'
const bigBtn =
  'flex min-h-20 min-w-0 flex-1 flex-col items-center justify-center rounded-full px-3 text-xl font-bold uppercase tracking-[0.1em] disabled:opacity-40 active:scale-[0.98] active:brightness-90'
/** Carte velours et or commune aux blocs de la télécommande. */
const card = 'rounded-2xl border border-gold/30 bg-black/25 p-4'
/** Colonne centrée : la télécommande garde une largeur de téléphone, même sur un PC. */
const column = 'mx-auto w-full max-w-xl'

type Command =
  | { type: 'start' | 'next' | 'prev' | 'toggleScores' | 'end' | 'horn' }
  | { type: 'skipTurn'; deadline: number }
  | { type: 'acceptAttempt'; attemptId: string }
  | { type: 'assignPlayer'; playerId: string; teamId: string | null }
  | { type: 'removePlayer'; playerId: string }
  | { type: 'autoAssign' }
  | { type: 'updateTeam'; teamId: string; name?: string; color?: string }
  | DuelCommand
  | WheelCommand
  | AmbianceCommand
  | MemoCommand
  | GoToCommand
  | { type: 'adjustScore'; teamId: string; points: number; reason: 'bonus' | 'correction' }

async function fetchHost(code: string): Promise<HostSnapshot> {
  const res = await fetch(`/api/host/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

/** Proposition reçue sur le canal de l'animateur (son adresse est secrète : seul le serveur y écrit). */
function isAttempt(x: unknown): x is AttemptRow {
  const a = x as Partial<AttemptRow> | null
  return !!a && typeof a.id === 'string' && typeof a.roundKey === 'string' && typeof a.teamId === 'string' && typeof a.text === 'string' && typeof a.createdAt === 'string'
}

export function Remote({ code }: { code: string }) {
  const [failed, setFailed] = useState<null | 'gone' | 'retry'>(null)
  const [live, setLive] = useState<AttemptRow[]>([])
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
    // Canal secret de l'animateur : une proposition s'affiche dès qu'elle arrive, avant même le rechargement complet.
    extraTopic: hostChannel ? { topic: hostTopic(hostChannel), onEvent: (event, payload) => { if (event === 'attempt' && isAttempt(payload)) setLive((l) => [...l.slice(-49), payload]) } } : undefined,
    refreshKey,
    shouldRetry: (e) => classifyError(e) !== 'gone',
  })

  const round = snapshot?.current?.kind === 'question' ? snapshot.current.round : null
  // Propositions de la manche : celles du dernier instantané, plus celles reçues depuis.
  const attempts = useMemo(() => {
    if (!snapshot) return []
    const known = new Set(snapshot.attempts.map((a) => a.id))
    const nick = new Map(snapshot.players.map((p) => [p.id, p.nickname]))
    const fresh = live.filter((a) => a.roundKey === snapshot.roundKey && !known.has(a.id)).map((a) => ({ ...a, nickname: nick.get(a.playerId) ?? '?' }))
    return [...snapshot.attempts, ...fresh]
  }, [snapshot, live])
  const goodTeams = useMemo(() => new Set((round?.team?.results ?? []).filter((r) => r.correct).map((r) => r.teamId)), [round])
  // Le téléphone ne doit pas se mettre en veille pendant la soirée.
  useWakeLock()
  useTick(code, round?.status === 'open' ? (round.turn?.deadline ?? round.team?.revealAt ?? null) : null)
  // Réponse affichée toute seule : « Suivant » attend un instant, un appui parti trop tard la sauterait.
  const shownAt = snapshot?.current?.stepStartedAt ?? null
  const settling = !!useRemaining(round?.team?.auto && round.team.results && shownAt !== null ? shownAt + AUTO_REVEAL_HOLD_MS : null)

  // Roue à la télé : le gros bouton la range d'abord. Rangée à l'instant, « Suivant » attend un peu (un double appui passerait à la suite).
  const wheel = snapshot?.phase === 'playing' ? snapshot.wheel : null
  const wheelLeft = useRemaining(wheel?.startedAt != null ? wheel.startedAt + wheelSpinMs(snapshot?.wheelConfig ?? DEFAULT_WHEEL) : null)
  const turning = wheel?.startedAt != null && (wheelLeft === null || wheelLeft > 0)
  const [closedAt, setClosedAt] = useState(0)
  useEffect(() => {
    if (!closedAt) return
    const id = setTimeout(() => setClosedAt(0), 800)
    return () => clearTimeout(id)
  }, [closedAt])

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
      if (!res.ok) {
        // 400 : refus métier avec un message pour l'animateur (ex. « Plus de mots disponibles »).
        const body = res.status === 400 ? ((await res.json().catch(() => ({}))) as { error?: unknown }) : {}
        throw new HttpError(res.status, typeof body.error === 'string' ? body.error : undefined)
      }
      return true
    } catch (e) {
      setError(e instanceof HttpError && e.detail ? e.detail : 'Action impossible, réessayez.')
      return false
    } finally {
      setBusy(null)
      refetch()
    }
  }

  /** Outil de test : les équipes qui n'ont pas voté répondent au hasard. */
  async function simulateAnswers() {
    if (busy === 'simulate') return
    setBusy('simulate')
    setError(null)
    try {
      const res = await fetch(`/api/host/games/${code}/simulate-answers`, { method: 'POST' })
      if (!res.ok) throw new HttpError(res.status)
    } catch {
      setError('Simulation impossible, réessayez.')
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
    // « Suivant » vaut pour l'écran que l'animateur a sous les yeux : déjà changé entre-temps, le serveur l'ignore.
    void run(type, type === 'next' && snapshot.current ? { type: 'nextFrom', index: snapshot.position - 1, step: snapshot.current.step } : { type })
  }
  const end = () => {
    if (window.confirm('Terminer la partie ? Cette action est définitive.')) void run('end', { type: 'end' })
  }

  return (
    <main className={shell}>
      <header className="sticky top-0 z-10 border-b border-gold/40 bg-velvet/95 shadow-lg backdrop-blur-sm">
        <div className={`${column} flex flex-col gap-3 px-4 py-3`}>
          <div className="flex items-center gap-3">
            <OrganizerMenu />
            <MonkeyHead className="h-11 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">TÉLÉCOMMANDE · SOIRÉE {snapshot.code}</p>
              <h1 className="truncate font-display text-xl font-bold text-cream">{headerLabel(snapshot)}</h1>
              {snapshot.quizTitle ? <p className="truncate text-xs text-cream/70">Quiz : {snapshot.quizTitle}</p> : null}
            </div>
            {/* Toujours sous la main (en-tête fixe) : corne de bateau et « Votre attention ! » sur la télé. */}
            <button
              type="button"
              disabled={busy === 'horn'}
              onClick={() => { navigator.vibrate?.(60); void run('horn', { type: 'horn' }) }}
              aria-label="Rappeler tout le monde à l'ordre (corne de bateau sur la télé)"
              className="flex h-12 shrink-0 items-center gap-1 rounded-xl border-2 border-gold/70 bg-black/30 px-2 text-sm font-bold text-gold-light disabled:opacity-40 active:scale-95"
            >
              <span aria-hidden className="text-2xl">🚢</span>Chut !
            </button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {snapshot.teams.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-2 rounded-full py-1 pl-3 pr-1 text-sm font-bold ring-1 ring-gold/70"
                style={{ backgroundColor: t.color, color: textOn(t.color) }}
              >
                <span className="max-w-[9rem] truncate font-elegant text-base italic">{t.name}</span>
                <span className="min-w-8 rounded-full bg-black/30 px-2 text-center tabular-nums text-cream">{t.score}</span>
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div className={`${column} flex flex-1 flex-col gap-4 px-4 py-5`}>
        {snapshot.phase === 'lobby' ? <QuizCard snapshot={snapshot} /> : null}
        {snapshot.phase === 'lobby' ? (
          <section className={`${card} flex flex-col items-center gap-2 text-center`}>
            <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">SUR LA TÉLÉ</p>
            <CastButton code={snapshot.code} />
            <p className="mt-1 text-xs text-cream/60">ou ouvrir l&apos;écran sur l&apos;ordinateur branché à la télé :</p>
            <a
              href={`/ecran/${snapshot.code}`}
              target="_blank"
              rel="noopener"
              className="break-all font-display text-xl font-bold text-gold-light underline-offset-4 hover:underline"
            >
              {tvUrl} ↗
            </a>
            <div className="gold-rule my-1 w-2/3" />
            <p className="font-elegant text-lg italic text-cream/80">Les invités scannent le QR code affiché à l&apos;écran.</p>
            <p className="text-sm text-cream/70">Un invité à distance : envoie-lui le lien.</p>
            <InviteButton code={snapshot.code} />
            <a
              href={`/jouer/${snapshot.code}`}
              target="_blank"
              rel="noopener"
              className="mt-1 text-sm text-cream/70 underline underline-offset-4"
            >
              Voir l&apos;écran d&apos;un joueur ↗
            </a>
            <a
              href={`/animer/${snapshot.code}/simulateur`}
              target="_blank"
              rel="noopener"
              className="text-sm text-cream/70 underline underline-offset-4"
            >
              Tester seul : simuler des invités ↗
            </a>
          </section>
        ) : null}
        {snapshot.phase === 'lobby' ? (
          <TeamsEditor
            teams={snapshot.teams}
            busy={busy}
            onUpdate={(teamId, patch) => void run(`team:${teamId}`, { type: 'updateTeam', teamId, ...patch })}
          />
        ) : null}
        {snapshot.phase === 'lobby' ? (
          <PlayersPanel
            players={snapshot.players}
            teams={snapshot.teams}
            lobby={snapshot.phase === 'lobby'}
            busy={busy}
            onAssign={(playerId, teamId) => void run(`assign:${playerId}`, { type: 'assignPlayer', playerId, teamId })}
            onRemove={(p) => {
              const after = snapshot.phase === 'lobby' ? 'Son téléphone reviendra à l’inscription.' : 'La partie est commencée : il ne pourra plus revenir. Les points restent à l’équipe.'
              if (window.confirm(`Supprimer ${p.nickname} de la soirée ?\n${after}`)) void run(`assign:${p.id}`, { type: 'removePlayer', playerId: p.id })
            }}
            onAuto={() => void run('autoAssign', { type: 'autoAssign' })}
          />
        ) : null}

        {snapshot.phase === 'ended' ? <NextGamePanel code={snapshot.code} nextCode={snapshot.nextCode} /> : null}

        {snapshot.host && (snapshot.host.answer || snapshot.host.notes) ? (
          <section className="rounded-2xl border-2 border-gold/80 bg-black/30 p-4 shadow-[0_0_24px_rgba(201,162,75,0.15)]">
            {snapshot.host.answer ? (
              <>
                <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">RÉPONSE · VISIBLE PAR VOUS SEUL</p>
                <p className="whitespace-pre-line break-words text-3xl font-bold">{snapshot.host.answer}</p>
              </>
            ) : null}
            {snapshot.host.notes ? <p className="mt-2 whitespace-pre-line break-words text-base text-cream/80">{snapshot.host.notes}</p> : null}
          </section>
        ) : null}

        {snapshot.current?.kind === 'intro' && snapshot.current.intro && !snapshot.current.intro.board ? (
          <section className={`${card} flex flex-col gap-2`} aria-label="Règle à annoncer">
            <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">À EXPLIQUER À L&apos;ORAL</p>
            <p className="text-lg leading-snug">{announcement(snapshot.current.intro, snapshot.current.step).rule}</p>
          </section>
        ) : null}

        {snapshot.phase === 'playing' ? <LastProposal attempts={attempts} teams={snapshot.teams} vote={!!snapshot.current?.round?.team} view={snapshot.current?.view ?? undefined} goodTeams={goodTeams} canAccept={(a) => canAccept(a, snapshot)} busy={busy} onAccept={(id) => void run(`accept:${id}`, { type: 'acceptAttempt', attemptId: id })} /> : null}

        {vote ? (
          <section className={`${card} flex flex-col gap-2`} aria-label="Vote des équipes">
            <div className="flex items-center justify-between gap-3">
              <Countdown deadline={snapshot.current?.round?.team?.deadline ?? null} className="text-3xl font-bold tabular-nums text-gold" />
              <p className="text-xl font-bold">{vote}</p>
            </div>
            {snapshot.current?.round?.status === 'open' && (snapshot.current.round.team?.answered.length ?? 0) < snapshot.teams.length ? (
              <button
                type="button"
                disabled={busy === 'simulate'}
                onClick={() => void simulateAnswers()}
                className="self-start text-sm text-cream/60 underline underline-offset-4 disabled:opacity-40"
              >
                🎲 Test : faire répondre les équipes au hasard
              </button>
            ) : null}
          </section>
        ) : null}

        {round?.turn && canSkipTurn(round) ? (
          <section className={`${card} flex flex-col gap-3`} aria-label="Tour par tour">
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
              className="gold-button min-h-16 rounded-full text-xl font-bold uppercase tracking-[0.1em] disabled:opacity-40 active:brightness-90"
            >
              Passer le tour
            </button>
            <button
              type="button"
              disabled={busy === 'simulate'}
              onClick={() => void simulateAnswers()}
              className="self-start text-sm text-cream/60 underline underline-offset-4 disabled:opacity-40"
            >
              🎲 Test : faire proposer un prix par {snapshot.teams.find((t) => t.id === round.turn?.teamId)?.name ?? 'l’équipe'}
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

        <MemoAuto snapshot={snapshot} run={run} />

        <DuelPanel key={snapshot.current?.itemId ?? 'none'} snapshot={snapshot} busy={busy} run={run} onPending={setDuelPending} />

        <CalcPhonesSwitch snapshot={snapshot} busy={busy} run={run} />

        {snapshot.current?.programme ? (
          <section className={`${card} flex flex-col gap-2`} aria-label="Présentation du programme">
            <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">AU PROGRAMME</p>
            {snapshot.current.programme.shown.length ? (
              <>
                <p className="text-xl font-bold">{snapshot.current.programme.shown.at(-1)!.title}</p>
                {snapshot.nextWheel ? <p className="text-sm text-cream/70">Tous les jeux y sont : « Suivant » présente la roue.</p> : null}
              </>
            ) : <p className="text-lg leading-snug">Chaque « Suivant » fait apparaître un jeu sur la télé.</p>}
          </section>
        ) : null}

        <Attempts
          attempts={attempts}
          goodTeams={goodTeams}
          teams={snapshot.teams}
          vote={!!snapshot.current?.round?.team}
          view={snapshot.current?.view ?? undefined}
          canAccept={(a) => canAccept(a, snapshot)}
          busy={busy}
          onAccept={(id) => void run(`accept:${id}`, { type: 'acceptAttempt', attemptId: id })}
        />

        {snapshot.phase === 'playing' ? (
          <button
            type="button"
            disabled={!c.canToggleScores || busy === 'toggleScores'}
            onClick={() => void run('toggleScores', { type: 'toggleScores' })}
            className={`${card} flex min-h-14 items-center justify-between gap-3 text-left disabled:opacity-40`}
            aria-pressed={snapshot.overlay === 'scores'}
          >
            <span className="text-lg font-bold">Scores à l&apos;écran</span>
            <span
              aria-hidden
              className={`flex h-8 w-14 items-center rounded-full p-1 ring-1 ring-gold/70 transition-colors ${snapshot.overlay === 'scores' ? 'bg-gold' : 'bg-black/40'}`}
            >
              <span className={`h-6 w-6 rounded-full bg-cream shadow transition-transform ${snapshot.overlay === 'scores' ? 'translate-x-6' : ''}`} />
            </span>
          </button>
        ) : null}

        {c.canAdjust ? (
          <TeamControls
            teams={snapshot.teams}
            busy={busy}
            onAdjust={(teamId, points, reason) => void run(`adj:${teamId}:${reason}:${points}`, { type: 'adjustScore', teamId, points, reason })}
          />
        ) : null}

        {snapshot.phase === 'playing' || snapshot.phase === 'lobby' ? <WheelPanel snapshot={snapshot} busy={busy} run={run} /> : null}

        <OutlinePanel snapshot={snapshot} busy={busy} run={run} />

        {snapshot.phase !== 'ended' ? <CryControls snapshot={snapshot} busy={busy} run={run} /> : null}

        {snapshot.phase !== 'ended' ? <AmbiancePanel snapshot={snapshot} busy={busy} run={run} /> : null}

        {snapshot.phase !== 'lobby' ? (
          <PlayersPanel
            players={snapshot.players}
            teams={snapshot.teams}
            lobby={false}
            busy={busy}
            onAssign={(playerId, teamId) => void run(`assign:${playerId}`, { type: 'assignPlayer', playerId, teamId })}
            onRemove={(p) => {
              const after = 'La partie est commencée : il ne pourra plus revenir. Les points restent à l’équipe.'
              if (window.confirm(`Supprimer ${p.nickname} de la soirée ?\n${after}`)) void run(`assign:${p.id}`, { type: 'removePlayer', playerId: p.id })
            }}
            onAuto={() => void run('autoAssign', { type: 'autoAssign' })}
          />
        ) : null}

        {snapshot.phase !== 'lobby' ? (
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-center text-sm text-cream/60">
            <a href={`/ecran/${snapshot.code}`} target="_blank" rel="noopener" className="underline underline-offset-4">Écran télé ↗</a>
            <a href={`/jouer/${snapshot.code}`} target="_blank" rel="noopener" className="underline underline-offset-4">Écran joueur ↗</a>
            <a href={`/animer/${snapshot.code}/simulateur`} target="_blank" rel="noopener" className="underline underline-offset-4">Simulateur ↗</a>
          </p>
        ) : null}

        {c.canEnd ? (
          <button type="button" onClick={end} disabled={busy === 'end'} className="mt-2 min-h-12 rounded-full border border-red-300/40 text-base font-bold text-red-200 active:bg-red-950/40">
            Terminer la partie
          </button>
        ) : null}
      </div>

      <footer className="sticky bottom-0 border-t border-gold/40 bg-velvet/95 shadow-[0_-4px_12px_rgba(0,0,0,0.4)] backdrop-blur-sm">
        <div className={`${column} flex flex-col gap-2 p-4`}>
        {error ? <p role="alert" className="text-center text-base text-red-300">{error}</p> : null}
        {snapshot.phase === 'playing' ? <WheelReplay snapshot={snapshot} busy={busy} run={run} /> : null}
        <div className="flex gap-3">
          {c.canStart ? (
            <button type="button" disabled={busy === 'start'} onClick={start} className={`${bigBtn} gold-button`}>
              <span>Lancer la partie</span>
              <span className="text-xs font-semibold normal-case tracking-normal opacity-80">Les questions s&apos;affichent sur la télé</span>
            </button>
          ) : (
            <>
              <button type="button" disabled={!c.canPrev || busy === 'prev' || duelPending} onClick={() => navigate('prev')} className={`${bigBtn} basis-2/5 border-2 border-gold/60 text-gold-light`}>
                ◀ Préc.
              </button>
              {wheel ? (
                <button
                  type="button"
                  disabled={turning || busy === 'wheel'}
                  onClick={() => { navigator.vibrate?.(15); void run('wheel', { type: 'wheelClose' }).then((ok) => { if (ok) setClosedAt(Date.now()) }) }}
                  className={`${bigBtn} basis-3/5 gold-button`}
                >
                  <span>{turning ? 'Elle tourne…' : 'Ranger la roue'}</span>
                  <span className="w-full truncate text-xs font-semibold normal-case tracking-normal opacity-80">La télé reprend où elle en était</span>
                </button>
              ) : (
                <button type="button" disabled={!c.canNext || busy === 'next' || duelPending || settling || closedAt > 0} onClick={() => navigate('next')} className={`${bigBtn} basis-3/5 gold-button`}>
                  <span>Suivant ▶</span>
                  {hint ? <span className="w-full truncate text-xs font-semibold normal-case tracking-normal opacity-80">{hint.text}</span> : null}
                </button>
              )}
            </>
          )}
        </div>
        </div>
      </footer>
    </main>
  )
}
