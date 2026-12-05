'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { classifyError, HttpError } from '../status'
import type { PlayerSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { gameTopic } from '@/lib/topics'
import { useGameChannel } from '@/client/useGameChannel'
import { SpeedAnswerInput } from '@/components/SpeedAnswerInput'
import { TeamBadge } from '@/components/TeamBadge'
import { PLAYER_ANSWER } from '@/formats/player-ui'
import { playerMode, roundWinnerId } from '@/client/player-mode'

const storageKey = (code: string) => `ledarddor:player:${code}`

async function fetchPublic(code: string): Promise<PublicSnapshot> {
  const res = await fetch(`/api/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

async function fetchMe(code: string, token: string): Promise<PlayerSnapshot> {
  const res = await fetch(`/api/games/${code}/me`, { headers: { 'x-player-token': token }, cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

const shell = 'flex min-h-dvh flex-col items-center gap-6 bg-[#1F2F3A] p-5 text-white'

const TEAM_ANSWER_ERRORS: Record<string, string> = {
  too_late: 'Temps écoulé !',
  closed: 'Manche terminée.',
  not_your_turn: 'Ce n\u2019est pas le tour de ton équipe.',
}

/** Envoie la réponse d'équipe ; rejette avec un message français si elle n'est pas enregistrée ('recorded' et 'won' = succès). */
async function sendTeamAnswer(code: string, token: string, text: string): Promise<void> {
  let result: string
  try {
    const res = await fetch(`/api/games/${code}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, text }),
    })
    if (!res.ok) throw new Error('answer')
    result = ((await res.json()) as { result: string }).result
  } catch {
    throw new Error('Envoi impossible, réessaie.')
  }
  const message = TEAM_ANSWER_ERRORS[result]
  if (message) throw new Error(message)
}

function Title() {
  return <h1 className="text-2xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
}

type PlayState =
  | { status: 'checking' }
  | { status: 'missing' }
  | { status: 'unreachable' }
  | { status: 'ready'; token: string | null }

function forgetToken(code: string) {
  try {
    localStorage.removeItem(storageKey(code))
  } catch {}
}

export function Play({ code }: { code: string }) {
  const [state, setState] = useState<PlayState>({ status: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [gameKey, setGameKey] = useState(0)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await fetchPublic(code)
      } catch (e) {
        if (alive) setState({ status: classifyError(e) === 'gone' ? 'missing' : 'unreachable' })
        return
      }
      let token: string | null = null
      try {
        token = localStorage.getItem(storageKey(code))
      } catch {}
      if (token) {
        try {
          await fetchMe(code, token)
        } catch (e) {
          // Panne passagère : on garde le jeton, Game réessaiera.
          if (classifyError(e) === 'gone') {
            token = null
            forgetToken(code)
          }
        }
      }
      if (alive) setState({ status: 'ready', token })
    })()
    return () => {
      alive = false
    }
  }, [code, attempt])

  if (state.status === 'checking') {
    return <main className={shell}><Title /><p className="text-lg text-white/70">Chargement…</p></main>
  }
  if (state.status === 'unreachable') {
    return (
      <main className={shell}>
        <Title />
        <p className="text-2xl font-semibold">Connexion difficile…</p>
        <button
          type="button"
          onClick={() => {
            setState({ status: 'checking' })
            setAttempt((n) => n + 1)
          }}
          className="rounded-2xl bg-[#B8864B] px-6 py-4 text-lg font-bold text-[#1F2F3A]"
        >
          Réessayer
        </button>
      </main>
    )
  }
  if (state.status === 'missing') {
    return (
      <main className={shell}>
        <Title />
        <p className="text-2xl font-semibold">Partie introuvable</p>
        <Link href="/jouer" className="rounded-2xl bg-[#B8864B] px-6 py-4 text-lg font-bold text-[#1F2F3A]">Saisir un autre code</Link>
      </main>
    )
  }
  return (
    <Game
      key={`${state.token ?? 'anon'}-${gameKey}`}
      code={code}
      token={state.token}
      onJoined={(token) => setState({ status: 'ready', token })}
      onGone={() => setState({ status: 'ready', token: null })}
      onRetry={() => setGameKey((n) => n + 1)}
    />
  )
}

function TeamPicker({ snapshot, code, token, nickname, current, onDone }: {
  snapshot: PublicSnapshot
  code: string
  token: string | null
  nickname: string
  current?: string
  onDone: (token: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function pick(teamId: string) {
    if (!nickname.trim()) {
      setError('Choisis un pseudo')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/games/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: nickname.trim(), teamId, ...(token ? { token } : {}) }),
      })
      if (!res.ok) throw new Error('join')
      const data = (await res.json()) as { token: string }
      try {
        localStorage.setItem(storageKey(code), data.token)
      } catch {}
      onDone(data.token)
    } catch {
      setError('Impossible de rejoindre, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      {snapshot.teams.map((t) => (
        <button
          key={t.id}
          type="button"
          disabled={busy || t.id === current}
          onClick={() => pick(t.id)}
          className="rounded-2xl px-5 py-5 text-left text-xl font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: t.color }}
        >
          {t.name}
          <span className="block text-sm font-medium opacity-90">
            {t.players} joueur{t.players > 1 ? 's' : ''}
          </span>
        </button>
      ))}
      {error ? <p role="alert" className="text-center text-red-300">{error}</p> : null}
    </div>
  )
}

function Game({ code, token, onJoined, onGone, onRetry }: { code: string; token: string | null; onJoined: (token: string) => void; onGone: () => void; onRetry: () => void }) {
  const [failed, setFailed] = useState(false)
  const fetchSnapshot = useCallback(async (): Promise<PublicSnapshot> => {
    try {
      const s = await (token ? fetchMe(code, token) : fetchPublic(code))
      setFailed(false)
      return s
    } catch (e) {
      if (token && e instanceof HttpError && e.status === 404) {
        // Joueur ou partie disparu : retour au formulaire.
        forgetToken(code)
        onGone()
      } else {
        setFailed(true)
      }
      throw e
    }
  }, [code, token, onGone])
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot, shouldRetry: (e) => classifyError(e) !== 'gone' })
  const [nickname, setNickname] = useState('')
  const [changing, setChanging] = useState(false)

  if (!snapshot) {
    if (failed) {
      return (
        <main className={shell}>
          <Title />
          <p className="text-2xl font-semibold">Connexion difficile…</p>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-2xl bg-[#B8864B] px-6 py-4 text-lg font-bold text-[#1F2F3A]"
          >
            Réessayer
          </button>
        </main>
      )
    }
    return <main className={shell}><Title /><p className="text-lg text-white/70">Chargement…</p></main>
  }

  const me = token && 'me' in snapshot ? (snapshot as PlayerSnapshot).me : null

  if (!token || !me) {
    return (
      <main className={shell}>
        <Title />
        <p className="text-lg">Partie {code}</p>
        <label htmlFor="nickname" className="w-full max-w-sm text-lg">Ton pseudo</label>
        <input
          id="nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={20}
          autoComplete="off"
          className="-mt-4 w-full max-w-sm rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-5 py-4 text-xl focus:outline-none"
        />
        <p className="w-full max-w-sm text-lg">Choisis ton équipe</p>
        <TeamPicker snapshot={snapshot} code={code} token={null} nickname={nickname} onDone={onJoined} />
      </main>
    )
  }

  const team = snapshot.teams.find((t) => t.id === me.teamId)
  const cur = snapshot.current
  const round = cur?.kind === 'question' ? cur.round : null
  const TeamAnswer = (round?.team || round?.turn) && cur?.view ? PLAYER_ANSWER[cur.view.format] : undefined
  const mode = playerMode(round, !!TeamAnswer)
  const winner = round?.status === 'closed' ? snapshot.teams.find((t) => t.id === roundWinnerId(round)) : undefined

  return (
    <main className={shell}>
      <Title />
      {team ? <TeamBadge name={team.name} color={team.color} detail={me.nickname} /> : null}
      {changing ? (
        <div className="flex w-full max-w-sm flex-col items-center gap-3">
          <p className="text-lg">Choisis ta nouvelle équipe</p>
          <TeamPicker
            snapshot={snapshot}
            code={code}
            token={token}
            nickname={me.nickname}
            current={me.teamId}
            onDone={() => setChanging(false)}
          />
          <button type="button" onClick={() => setChanging(false)} className="py-3 text-white/70 underline">Annuler</button>
        </div>
      ) : TeamAnswer && cur?.view && round && round.status === 'open' ? (
        <div className="w-full max-w-sm">
          <TeamAnswer
            key={cur.itemId + ':' + cur.step}
            view={cur.view}
            round={round}
            myTeamAnswer={(snapshot as PlayerSnapshot).myTeamAnswer ?? null}
            code={code}
            myTeamId={me.teamId}
            teams={snapshot.teams}
            onAnswer={(text) => sendTeamAnswer(code, token, text)}
          />
        </div>
      ) : mode === 'speed' ? (
        // Le champ de rapidité seulement pour une manche de rapidité ; une manche d'équipe sans PLAYER_ANSWER -> « Regardez l'écran ».
        <div className="w-full max-w-sm">
          <SpeedAnswerInput code={code} token={token} />
        </div>
      ) : winner ? (
        <p className="text-center text-3xl font-bold" style={{ color: winner.color }}>
          L&apos;équipe {winner.name} {round?.duel ? 'remporte le duel' : 'a trouvé'}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-3xl font-bold">Regardez l&apos;écran 👀</p>
          {team ? <p className="text-xl text-white/80">Score de {team.name} : {team.score}</p> : null}
        </div>
      )}
      {!changing ? (
        <button
          type="button"
          onClick={() => setChanging(true)}
          className="mt-auto w-full max-w-sm rounded-2xl border-2 border-white/30 px-5 py-4 text-lg font-semibold"
        >
          Changer d&apos;équipe
        </button>
      ) : null}
    </main>
  )
}
