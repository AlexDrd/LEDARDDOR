'use client'

import { useCallback, useEffect, useState } from 'react'
import { classifyError, HttpError } from '@/app/jouer/status'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { unlockAudio } from '@/client/audio'
import { useGameChannel } from '@/client/useGameChannel'
import { QrJoin } from '@/components/QrJoin'
import { Scoreboard, rankTeams } from '@/components/Scoreboard'
import { ScreenView } from '@/formats/swap-face/ScreenView'
import { gameTopic } from '@/lib/topics'
import { Confetti } from './Confetti'

const shell = 'flex min-h-dvh flex-col items-center justify-center gap-8 bg-[#1F2F3A] p-10 text-white'

async function fetchPublic(code: string): Promise<PublicSnapshot> {
  const res = await fetch(`/api/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

export function Screen({ code }: { code: string }) {
  const [launched, setLaunched] = useState(false)

  function launch() {
    // Le clic débloque l'audio (contexte créé puis repris).
    unlockAudio()
    setLaunched(true)
  }

  if (!launched) {
    return (
      <button type="button" onClick={launch} className={`${shell} w-full cursor-pointer`}>
        <h1 className="text-8xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
        <p className="text-5xl">Cliquez pour lancer la soirée</p>
      </button>
    )
  }
  return <Game code={code} />
}

function Game({ code }: { code: string }) {
  const [failed, setFailed] = useState<null | 'gone' | 'retry'>(null)
  const fetchSnapshot = useCallback(async () => {
    try {
      const s = await fetchPublic(code)
      setFailed(null)
      return s
    } catch (e) {
      setFailed(classifyError(e))
      throw e
    }
  }, [code])
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot })

  if (!snapshot && failed === 'gone') {
    return (
      <main className={shell}>
        <h1 className="text-7xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
        <p className="text-5xl">Partie introuvable</p>
      </main>
    )
  }
  if (!snapshot) {
    return (
      <main className={shell}>
        <h1 className="text-7xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
        <p className="text-5xl text-white/80">{failed === 'retry' ? 'Connexion difficile…' : 'Chargement…'}</p>
      </main>
    )
  }

  return (
    <main className={shell}>
      {snapshot.phase === 'lobby' ? <Lobby snapshot={snapshot} /> : null}
      {snapshot.phase === 'playing' ? <Playing snapshot={snapshot} /> : null}
      {snapshot.phase === 'ended' ? <Ended teams={snapshot.teams} /> : null}
      {snapshot.overlay === 'scores' && snapshot.phase !== 'ended' ? (
        <div className="tv-fade-in fixed inset-0 z-10 flex items-center justify-center bg-[#1F2F3A] p-10">
          <Scoreboard teams={snapshot.teams} />
        </div>
      ) : null}
    </main>
  )
}

function Lobby({ snapshot }: { snapshot: PublicSnapshot }) {
  // Rendu uniquement après le clic de lancement (donc côté navigateur).
  const origin = window.location.origin
  const url = `${origin}/jouer/${snapshot.code}`
  return (
    <div className="flex w-full flex-col items-center gap-10">
      <h1 className="text-7xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
      <div className="flex items-center gap-16">
        <QrJoin url={url} size={380} />
        <div className="flex flex-col items-center gap-4">
          <p className="text-5xl">Rejoignez la partie avec le code</p>
          <p className="text-[12rem] font-bold leading-none tracking-widest text-[#B8864B]">{snapshot.code}</p>
        </div>
      </div>
      <div className="flex w-full justify-center gap-8">
        {snapshot.teams.map((t) => (
          <div key={t.id} className="flex min-w-72 flex-col gap-3 rounded-3xl bg-white/10 p-6" style={{ borderTop: `12px solid ${t.color}` }}>
            <p className="text-5xl font-bold">{t.name}</p>
            <ul className="flex flex-col gap-1">
              {t.nicknames.map((n) => (
                <li key={n} className="tv-fade-in text-5xl text-white/90">{n}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function Playing({ snapshot }: { snapshot: PublicSnapshot }) {
  const cur = snapshot.current
  if (!cur) return null
  if (cur.kind === 'title') {
    return <h1 key={cur.itemId} className="tv-fade-in text-center text-9xl font-bold text-[#B8864B]">{cur.label}</h1>
  }
  if (cur.kind === 'scores') return <Scoreboard teams={snapshot.teams} />
  if (cur.view) return <ScreenView view={cur.view} round={cur.round} teams={snapshot.teams} />
  return null
}

function winningTeams(teams: TeamView[]): TeamView[] {
  const top = Math.max(...teams.map((t) => t.score))
  return teams.filter((t) => t.score === top)
}

function Ended({ teams }: { teams: TeamView[] }) {
  const [award, setAward] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setAward(true), 8000)
    return () => clearTimeout(id)
  }, [])

  if (!award) {
    return <div className="tv-fade-in w-full"><Scoreboard teams={rankTeams(teams)} title="Classement final" /></div>
  }
  const winners = winningTeams(teams)
  return (
    <div className="tv-fade-in flex w-full flex-col items-center gap-10">
      <Confetti />
      <h2 className="text-center text-6xl font-bold text-[#B8864B]">
        {winners.length > 1 ? 'Le Dard d\u2019Or est partagé !' : 'Le Dard d\u2019Or revient à…'}
      </h2>
      <div className="flex flex-wrap justify-center gap-16">
        {winners.map((t) => (
          <div key={t.id} className="flex flex-col items-center gap-4 text-center">
            <p className="text-9xl font-bold" style={{ color: t.color }}>{t.name}</p>
            <p className="max-w-3xl text-5xl text-white/90">{t.nicknames.join(' · ')}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
