'use client'

import { Fragment, useRef } from 'react'
import { jingleUrl, playJingle } from '@/client/ambiance'
import type { PublicSnapshot } from '@/engine/snapshot'
import { ELEVATOR_VOLUMES, ambianceOn, elevatorVolume, type AmbianceSwitch } from '@/lib/ambiance'

export type AmbianceCommand =
  | { type: 'ambiance'; key: AmbianceSwitch; on: boolean }
  | { type: 'jingleMute'; teamId: string; muted: boolean }
  | { type: 'elevatorVolume'; volume: number }

const SWITCHES: { key: AmbianceSwitch; label: string; hint: string }[] = [
  { key: 'jingles', label: '📣 Cris d’équipe', hint: 'Joués quand une équipe trouve.' },
  { key: 'ascenseur', label: '🛗 Musique d’ascenseur', hint: 'Après 20 s sans réponse.' },
  { key: 'reactions', label: '🍅 Réactions des joueurs', hint: 'Une fois la réponse tombée.' },
]

/** Volume de la musique d'ascenseur, cinq crans ; la télé suit tout de suite, même pendant qu'elle joue. */
function ElevatorVolume({ volume, busy, onChange }: { volume: number; busy: boolean; onChange: (volume: number) => void }) {
  const at = ELEVATOR_VOLUMES.findIndex((v) => v >= volume)
  const step = (by: number, label: string, sign: string) => (
    <button
      type="button"
      aria-label={label}
      disabled={busy || ELEVATOR_VOLUMES[at + by] === undefined}
      onClick={() => onChange(ELEVATOR_VOLUMES[at + by])}
      className="h-11 w-14 rounded-xl border border-gold/50 text-2xl font-bold leading-none text-gold-light disabled:opacity-30 active:scale-95"
    >
      {sign}
    </button>
  )
  return (
    <div role="group" aria-label="Volume de la musique d’ascenseur" className="flex items-center justify-between gap-3 pb-2">
      {step(-1, 'Baisser la musique', '−')}
      <span role="img" aria-label={`Volume ${volume} %`} className="flex flex-1 items-end justify-center gap-1.5">
        {ELEVATOR_VOLUMES.map((v, i) => <span key={v} className={`w-5 rounded-sm ${i <= at ? 'bg-gold' : 'bg-white/15'}`} style={{ height: `${10 + i * 5}px` }} />)}
      </span>
      {step(1, 'Monter la musique', '+')}
    </div>
  )
}

/** Télécommande : couper ou remettre ce qui s'invite sur la télé ; couper un cri en train de passer l'arrête aussitôt. */
export function AmbiancePanel({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'ambiance' | 'jingles' | 'teams'>
  busy: string | null
  run: (key: string, cmd: AmbianceCommand) => Promise<boolean>
}) {
  const silence = useRef<(() => void) | null>(null)
  const cries = snapshot.teams.flatMap((t) => { const jingle = snapshot.jingles?.[t.id]; return jingle ? [{ team: t, jingle }] : [] })
  return (
    <section className="flex flex-col gap-1 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Ambiance">
      <p className="text-sm tracking-[0.3em] text-gold-light">🎉 AMBIANCE</p>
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
            <ElevatorVolume volume={elevatorVolume(snapshot.ambiance)} busy={busy === 'elevatorVolume'} onChange={(volume) => void run('elevatorVolume', { type: 'elevatorVolume', volume })} />
          ) : null}
          </Fragment>
        )
      })}
      {cries.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2 border-t border-gold/30 pt-3" aria-label="Cris enregistrés">
          {cries.map(({ team, jingle }) => (
            <li key={team.id} className="flex items-center gap-2">
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-gold" style={{ backgroundColor: team.color }} />
              <span className="min-w-0 flex-1 text-sm leading-tight"><b className="block truncate">{team.name}</b><span className="block truncate text-cream/60">par {jingle.by}</span></span>
              <button
                type="button"
                aria-label={`Écouter le cri de ${team.name} sur ce téléphone`}
                onClick={() => { silence.current?.(); silence.current = playJingle(jingleUrl(jingle)) }}
                className="min-h-11 min-w-11 rounded-xl border border-gold/50 text-gold-light active:scale-95"
              >
                ▶
              </button>
              <button
                type="button"
                aria-pressed={!!jingle.muted}
                disabled={busy === `cry:${team.id}`}
                onClick={() => void run(`cry:${team.id}`, { type: 'jingleMute', teamId: team.id, muted: !jingle.muted })}
                className={`min-h-11 w-24 shrink-0 rounded-xl border text-sm font-bold disabled:opacity-40 active:scale-95 ${jingle.muted ? 'border-red-300/70 bg-red-950/50 text-red-200' : 'border-gold/50 text-gold-light'}`}
              >
                {jingle.muted ? '🔇 Coupé' : '🔊 Actif'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
