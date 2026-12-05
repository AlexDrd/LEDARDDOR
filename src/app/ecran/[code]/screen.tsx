'use client'

import { useCallback, useEffect, useState } from 'react'
import { classifyError, HttpError } from '@/app/jouer/status'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { unlockAudio } from '@/client/audio'
import { useGameChannel } from '@/client/useGameChannel'
import { useTick } from '@/client/useTick'
import { QrJoin } from '@/components/QrJoin'
import { Scoreboard, rankTeams } from '@/components/Scoreboard'
import { FORMAT_UI } from '@/formats/ui'
import { gameTopic } from '@/lib/topics'
import { Confetti } from './Confetti'

// Une télé ne défile pas : la page est figée à la taille de la fenêtre.
const shell = 'flex h-dvh flex-col items-center justify-center gap-6 overflow-hidden bg-[#1F2F3A] p-6 text-white'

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
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot, shouldRetry: (e) => classifyError(e) !== 'gone' })
  const round = snapshot?.current?.kind === 'question' ? snapshot.current.round : null
  useTick(code, round?.status === 'open' ? (round.turn?.deadline ?? null) : null)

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

/** Lignes de noms visibles par équipe : les noms restent à 48 px, la liste s'adapte à la hauteur. */
function useNameRows(): number {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => {
    const onResize = () => setH(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  // 576 px = marges + titre + QR + en-tête de carte ; 52 px par nom. 864 px -> 5 lignes, 1080 px -> 9.
  return Math.max(3, Math.floor((h - 576) / 52))
}

/** Liste de pseudos à 48 px ; au-delà de la capacité, « +N ». */
function NameList({ names, capacity, cols, muted }: { names: string[]; capacity: number; cols: 1 | 2; muted?: boolean }) {
  const extra = names.length > capacity ? names.length - (capacity - 1) : 0
  const shown = extra ? names.slice(0, capacity - 1) : names
  return (
    <ul className={`grid gap-x-6 gap-y-1 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {shown.map((n, i) => (
        <li key={`${n}-${i}`} className={`tv-fade-in truncate text-5xl leading-none ${muted ? 'text-white/60' : 'text-white/90'}`}>{n}</li>
      ))}
      {extra ? <li className="text-5xl leading-none text-[#B8864B]">+{extra}</li> : null}
    </ul>
  )
}

function TeamColumn({ teams, rows }: { teams: TeamView[]; rows: number }) {
  // Deux équipes empilées se partagent la hauteur (une ligne de titre en plus par carte).
  const perCard = teams.length > 1 ? Math.max(2, Math.floor((rows - 1) / 2)) : rows
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {teams.map((t) => (
        <div key={t.id} className="flex min-h-0 flex-col gap-3 overflow-hidden rounded-3xl bg-white/10 p-6" style={{ borderTop: `12px solid ${t.color}` }}>
          <p className="flex items-baseline justify-between gap-4 text-5xl font-bold leading-none">
            <span className="truncate">{t.name}</span>
            <span className="shrink-0 text-4xl text-white/70">{t.players}</span>
          </p>
          <NameList names={t.nicknames} capacity={perCard} cols={1} />
        </div>
      ))}
    </div>
  )
}

function Lobby({ snapshot }: { snapshot: PublicSnapshot }) {
  // Rendu uniquement après le clic de lancement (donc côté navigateur).
  const origin = window.location.origin
  const url = `${origin}/jouer/${snapshot.code}`
  const rows = useNameRows()
  const half = Math.ceil(snapshot.teams.length / 2)
  const left = snapshot.teams.slice(0, half)
  const right = snapshot.teams.slice(half)
  const connected = snapshot.unassigned.length + snapshot.teams.reduce((n, t) => n + t.players, 0)
  return (
    <div className="flex min-h-0 w-full flex-col items-center gap-6">
      <h1 className="text-6xl font-bold leading-none text-[#B8864B]">Le Dard d&apos;Or</h1>
      <div className="flex items-center gap-16">
        <QrJoin url={url} size={300} />
        <div className="flex flex-col items-center gap-2">
          <p className="text-4xl">Rejoignez la partie avec le code</p>
          <p className="text-[9rem] font-bold leading-none tracking-widest text-[#B8864B]">{snapshot.code}</p>
          <p className="text-4xl text-white/80">{origin.replace(/^https?:\/\//, '')}/jouer</p>
        </div>
        {/* Réservé à l'animateur : la télécommande exige la connexion, un joueur qui scanne tombe sur la page de connexion. */}
        <div className="flex flex-col items-center gap-2 opacity-80">
          <QrJoin url={`${origin}/animer/${snapshot.code}`} size={140} />
          <p className="text-2xl text-white/70">Animateur</p>
        </div>
      </div>
      <div className="flex w-full min-h-0 flex-1 justify-center gap-6">
        <TeamColumn teams={left} rows={rows} />
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-3xl border-4 border-dashed border-white/25 p-6">
          <p className="flex items-baseline justify-between gap-4 text-5xl font-bold leading-none text-white/80">
            <span>Sans équipe</span>
            <span className="shrink-0 text-4xl">{snapshot.unassigned.length}</span>
          </p>
          <p className="text-3xl text-white/60">{connected} connecté{connected > 1 ? 's' : ''}</p>
          <NameList names={snapshot.unassigned} capacity={Math.max(2, (rows - 1) * 2)} cols={2} muted />
        </div>
        <TeamColumn teams={right} rows={rows} />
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
  if (cur.view) {
    const ui = FORMAT_UI[cur.view.format]
    if (!ui) return null // format inconnu de ce client (version plus ancienne)
    const { ScreenView } = ui
    return <ScreenView view={cur.view} round={cur.round} teams={snapshot.teams} stepStartedAt={cur.stepStartedAt} />
  }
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
