'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { PlayerSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { gameTopic } from '@/server/broadcaster'
import { useGameChannel } from '@/client/useGameChannel'
import { SpeedAnswerInput } from '@/components/SpeedAnswerInput'
import { TeamBadge } from '@/components/TeamBadge'

const storageKey = (code: string) => `ledarddor:player:${code}`

async function fetchPublic(code: string): Promise<PublicSnapshot> {
  const res = await fetch(`/api/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

async function fetchMe(code: string, token: string): Promise<PlayerSnapshot> {
  const res = await fetch(`/api/games/${code}/me`, { headers: { 'x-player-token': token }, cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

const shell = 'flex min-h-dvh flex-col items-center gap-6 bg-[#1F2F3A] p-5 text-white'

function Title() {
  return <h1 className="text-2xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
}

export function Play({ code }: { code: string }) {
  const [state, setState] = useState<{ status: 'checking' } | { status: 'missing' } | { status: 'ready'; token: string | null }>({ status: 'checking' })

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await fetchPublic(code)
      } catch {
        if (alive) setState({ status: 'missing' })
        return
      }
      let token: string | null = null
      try {
        token = localStorage.getItem(storageKey(code))
      } catch {}
      if (token) {
        try {
          await fetchMe(code, token)
        } catch {
          token = null
          try {
            localStorage.removeItem(storageKey(code))
          } catch {}
        }
      }
      if (alive) setState({ status: 'ready', token })
    })()
    return () => {
      alive = false
    }
  }, [code])

  if (state.status === 'checking') {
    return <main className={shell}><Title /><p className="text-lg text-white/70">Chargement…</p></main>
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
      key={state.token ?? 'anon'}
      code={code}
      token={state.token}
      onJoined={(token) => setState({ status: 'ready', token })}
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

function Game({ code, token, onJoined }: { code: string; token: string | null; onJoined: (token: string) => void }) {
  const fetchSnapshot = useCallback(
    (): Promise<PublicSnapshot> => (token ? fetchMe(code, token) : fetchPublic(code)),
    [code, token],
  )
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot })
  const [nickname, setNickname] = useState('')
  const [changing, setChanging] = useState(false)

  if (!snapshot) {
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
  const winner = round?.status === 'closed' ? snapshot.teams.find((t) => t.id === round.winner?.teamId) : undefined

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
      ) : round?.status === 'open' ? (
        <div className="w-full max-w-sm">
          <SpeedAnswerInput code={code} token={token} />
        </div>
      ) : winner ? (
        <p className="text-center text-3xl font-bold" style={{ color: winner.color }}>
          L&apos;équipe {winner.name} a trouvé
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
