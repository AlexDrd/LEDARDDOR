'use client'

import type { HostSnapshot } from '@/engine/snapshot'
import { AvatarIcon } from '@/components/AvatarIcon'
import { textOn } from '@/lib/team-colors'

type Player = HostSnapshot['players'][number]
type Team = HostSnapshot['teams'][number]

/**
 * Placement des joueurs : sous chaque pseudo, un bouton par équipe (couleur de l'équipe).
 * Au salon : placer, déplacer, supprimer. En jeu (`lobby` faux) : placer les joueurs encore sans équipe, et une liste repliée pour supprimer quelqu'un qui s'en va.
 */
export function PlayersPanel({ players, teams, lobby, busy, onAssign, onRemove, onAuto }: {
  players: Player[]
  teams: Team[]
  lobby: boolean
  busy: string | null
  onAssign: (playerId: string, teamId: string | null) => void
  onRemove: (player: Player) => void
  onAuto: () => void
}) {
  const unassigned = players.filter((p) => p.teamId === null)

  const bin = (p: Player) => (
    <button
      type="button"
      aria-label={`Supprimer ${p.nickname} de la soirée`}
      disabled={busy === `assign:${p.id}`}
      onClick={() => onRemove(p)}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-300/40 bg-red-950/40 text-xl active:scale-95 disabled:opacity-40"
    >
      <span aria-hidden>🗑</span>
    </button>
  )
  const who = (p: Player) => (
    <span className="flex min-w-0 flex-1 items-center gap-2"><AvatarIcon id={p.avatar} size="2rem" /><span className="min-w-0 truncate pr-1 font-elegant text-xl font-bold italic">{p.nickname}</span></span>
  )

  const row = (p: Player) => (
    <li key={p.id} className="flex flex-col gap-2 rounded-xl border border-gold/15 bg-black/20 p-3">
      <div className="flex items-center justify-between gap-2">
        {who(p)}
        {lobby && p.teamId !== null ? (
          <button
            type="button"
            disabled={busy === `assign:${p.id}`}
            onClick={() => onAssign(p.id, null)}
            className="min-h-11 shrink-0 rounded-xl px-2 text-sm text-cream/70 underline disabled:opacity-40"
          >
            Sans équipe
          </button>
        ) : null}
        {bin(p)}
      </div>
      <div className="flex gap-2">
        {teams.map((t) => {
          const current = p.teamId === t.id
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={current}
              disabled={current || busy === `assign:${p.id}`}
              onClick={() => onAssign(p.id, t.id)}
              className="min-h-12 min-w-0 flex-1 truncate rounded-xl px-2 text-base font-bold disabled:cursor-default active:brightness-90"
              style={{
                backgroundColor: current ? t.color : 'transparent',
                color: current ? textOn(t.color) : 'var(--color-cream)',
                border: `3px solid ${t.color}`,
                opacity: !current && p.teamId !== null ? 0.6 : 1,
              }}
            >
              {t.name}
            </button>
          )
        })}
      </div>
    </li>
  )

  // En jeu, tout le monde placé : repliée, la liste ne gêne pas la conduite de la partie.
  if (!lobby && unassigned.length === 0) {
    if (players.length === 0) return null
    return (
      <details className="rounded-2xl border border-gold/30 bg-black/25 px-4 py-2">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-gold-light">👥 Les invités ({players.length}) : quelqu&apos;un s&apos;en va ?</summary>
        <ul className="flex flex-col gap-2 pb-2 pt-1">
          {teams.flatMap((t) => players.filter((p) => p.teamId === t.id).map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-full ring-1 ring-gold" style={{ backgroundColor: t.color }} />
              {who(p)}
              {bin(p)}
            </li>
          )))}
        </ul>
      </details>
    )
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Équipes des joueurs">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-baseline gap-2 font-display text-lg font-bold tracking-[0.1em] text-gold-light">
          LES INVITÉS
          <span className="rounded-full bg-gold/20 px-2 font-sans text-sm tracking-normal text-cream">{players.length}</span>
          {unassigned.length ? <span className="font-sans text-sm font-normal tracking-normal text-cream/70">· {unassigned.length} sans équipe</span> : null}
        </h2>
        {lobby && unassigned.length ? (
          <button
            type="button"
            disabled={busy === 'autoAssign'}
            onClick={onAuto}
            className="shrink-0 rounded-full border-2 border-gold/70 px-3 py-2 text-sm font-bold text-gold-light disabled:opacity-40"
          >
            Répartir au hasard
          </button>
        ) : null}
      </div>
      {players.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <p className="twinkle text-2xl text-gold-light" aria-hidden>✦</p>
          <p className="font-elegant text-lg italic text-cream/80">En attente des premiers invités…</p>
          <p className="text-sm text-cream/60">Ils apparaîtront ici dès qu&apos;ils auront scanné le QR code.</p>
        </div>
      ) : null}
      {unassigned.length ? <ul className="flex flex-col gap-2">{unassigned.map(row)}</ul> : null}
      {lobby
        ? teams.map((t) => {
            const members = players.filter((p) => p.teamId === t.id)
            if (members.length === 0) return null
            return (
              <div key={t.id} className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <span aria-hidden className="h-3 w-3 rounded-full ring-1 ring-gold" style={{ backgroundColor: t.color }} />
                  {t.name} ({members.length})
                </h3>
                <ul className="flex flex-col gap-2">{members.map(row)}</ul>
              </div>
            )
          })
        : null}
    </section>
  )
}
