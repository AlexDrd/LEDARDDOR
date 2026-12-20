'use client'

import { Fragment, useRef } from 'react'
import { jingleUrl, playJingle } from '@/client/ambiance'
import type { PublicSnapshot } from '@/engine/snapshot'
import { ambianceOn, elevatorVolume, soundVolume, type AmbianceSwitch } from '@/lib/ambiance'
import { VolumeButtons } from './volume-buttons'

export type AmbianceCommand =
  | { type: 'ambiance'; key: AmbianceSwitch; on: boolean }
  | { type: 'jingleMute'; teamId: string; muted: boolean }
  | { type: 'jingleVolume'; teamId: string; volume: number }
  | { type: 'jingleRemove'; teamId: string }
  | { type: 'elevatorVolume'; volume: number }
  | { type: 'soundVolume'; volume: number }

const SWITCHES: { key: AmbianceSwitch; label: string; hint: string }[] = [
  { key: 'jingles', label: '📣 Cris d’équipe', hint: 'Tous à la fois ; équipe par équipe, c’est plus haut.' },
  { key: 'ascenseur', label: '🛗 Musique d’ascenseur', hint: 'Après 20 s sans réponse.' },
  { key: 'reactions', label: '🍅 Réactions des joueurs', hint: 'Une fois la réponse tombée.' },
]

const square = 'h-11 w-11 shrink-0 rounded-xl border border-gold/50 text-2xl font-bold leading-none text-gold-light disabled:opacity-30 active:scale-95'

/** Cris d'équipe, sous la main pendant toute la partie : pour chaque équipe, l'écouter ici, régler son volume, le couper ou le remettre, l'effacer. */
export function CryControls({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'ambiance' | 'jingles' | 'teams'>
  busy: string | null
  run: (key: string, cmd: AmbianceCommand) => Promise<boolean>
}) {
  const playing = useRef<ReturnType<typeof playJingle> | null>(null)
  const cries = snapshot.teams.flatMap((t) => { const jingle = snapshot.jingles?.[t.id]; return jingle ? [{ team: t, jingle }] : [] })
  if (cries.length === 0 || !ambianceOn(snapshot.ambiance, 'jingles')) return null
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-gold/30 bg-black/25 p-3" aria-label="Cris d'équipe">
      <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">📣 CRIS D&apos;ÉQUIPE</p>
      <ul className="flex flex-col gap-2">
        {cries.map(({ team, jingle }) => {
          const volume = jingle.volume ?? 100
          const waiting = busy === `cry:${team.id}`
          return (
            <li key={team.id} className="flex flex-wrap items-center gap-1.5 border-t border-gold/15 pt-2 first:border-0 first:pt-0">
              <button
                type="button"
                aria-label={`Écouter le cri de ${team.name} sur ce téléphone`}
                onClick={() => {
                  playing.current?.stop()
                  playing.current = playJingle(jingleUrl(jingle))
                  playing.current.setLevel(volume)
                }}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left active:scale-95"
              >
                <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-gold" style={{ backgroundColor: team.color }} />
                <span className={`min-w-0 flex-1 text-sm leading-tight ${jingle.muted ? 'opacity-50' : ''}`}>
                  <b className="block truncate">{team.name}</b><span className="block truncate text-xs text-cream/60">▶ {jingle.by}</span>
                </span>
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={!jingle.muted}
                aria-label={`Cri de ${team.name}`}
                disabled={waiting}
                onClick={() => void run(`cry:${team.id}`, { type: 'jingleMute', teamId: team.id, muted: !jingle.muted })}
                className={`${square} ${jingle.muted ? 'border-red-300/70 bg-red-950/60' : ''}`}
              >
                <span aria-hidden className="text-xl">{jingle.muted ? '🔇' : '🔊'}</span>
              </button>
              <button
                type="button"
                aria-label={`Supprimer le cri de ${team.name}`}
                disabled={waiting}
                onClick={() => {
                  if (!window.confirm(`Supprimer le cri de ${team.name} ?\nL’équipe pourra en enregistrer un autre depuis un téléphone.`)) return
                  playing.current?.stop()
                  void run(`cry:${team.id}`, { type: 'jingleRemove', teamId: team.id })
                }}
                className={`${square} border-red-300/40 bg-red-950/40`}
              >
                <span aria-hidden className="text-xl">🗑</span>
              </button>
              <VolumeButtons what={`le cri de ${team.name}`} volume={volume} busy={waiting || !!jingle.muted} onChange={(v) => run(`cry:${team.id}`, { type: 'jingleVolume', teamId: team.id, volume: v })} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Télécommande : couper ou remettre ce qui s'invite sur la télé ; couper un cri en train de passer l'arrête aussitôt. */
export function AmbiancePanel({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'ambiance'>
  busy: string | null
  run: (key: string, cmd: AmbianceCommand) => Promise<boolean>
}) {
  return (
    <section className="flex flex-col gap-1 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Ambiance">
      <p className="text-sm tracking-[0.3em] text-gold-light">🎉 AMBIANCE</p>
      <p className="mt-1">
        <span className="block text-lg font-bold leading-tight">🔊 Volume des sons</span>
        <span className="text-xs text-cream/60">Tous les sons de la télé, tout de suite.</span>
      </p>
      <VolumeButtons what="tous les sons" volume={soundVolume(snapshot.ambiance)} busy={busy === 'soundVolume'} onChange={(volume) => run('soundVolume', { type: 'soundVolume', volume })} />
      {SWITCHES.map(({ key, label, hint }) => {
        const on = ambianceOn(snapshot.ambiance, key)
        return (
          <Fragment key={key}>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            disabled={busy === `ambiance:${key}`}
            onClick={() => void run(`ambiance:${key}`, { type: 'ambiance', key, on: !on })}
            className="flex min-h-14 items-center justify-between gap-3 text-left disabled:opacity-40"
          >
            <span>
              <span className="block text-lg font-bold leading-tight">{label}</span>
              <span className="text-xs text-cream/60">{hint}</span>
            </span>
            <span aria-hidden className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 ring-1 ring-gold/70 transition-colors ${on ? 'bg-gold' : 'bg-black/40'}`}>
              <span className={`h-6 w-6 rounded-full bg-cream shadow transition-transform ${on ? 'translate-x-6' : ''}`} />
            </span>
          </button>
          {key === 'ascenseur' && on ? (
            <VolumeButtons what="la musique d’ascenseur" volume={elevatorVolume(snapshot.ambiance)} busy={busy === 'elevatorVolume'} onChange={(volume) => run('elevatorVolume', { type: 'elevatorVolume', volume })} />
          ) : null}
          </Fragment>
        )
      })}
    </section>
  )
}
