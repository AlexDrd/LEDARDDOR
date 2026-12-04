'use client'

import { useState } from 'react'
import type { HostSnapshot } from '@/engine/snapshot'
import { duelControls } from './view-logic'

export type DuelCommand =
  | { type: 'duelJudge'; ok: boolean; face?: number; expected: number }
  | { type: 'duelUndo'; expected: number }

const KEY = 'duel'
const btn = 'min-h-16 rounded-2xl text-xl font-bold disabled:opacity-40 active:brightness-90'

export function RemotePanel({ snapshot, busy, run }: {
  snapshot: HostSnapshot
  busy: string | null
  run: (key: string, cmd: DuelCommand) => Promise<boolean>
}) {
  // `expected` du dernier envoi : les boutons restent bloqués tant que l'instantané ne l'a pas fait avancer.
  const [sent, setSent] = useState<number | null>(null)
  // Confirmation d'annulation, valable pour un seul `expected`.
  const [confirmFor, setConfirmFor] = useState<number | null>(null)

  const round = snapshot.current?.kind === 'question' ? snapshot.current.round : null
  const duel = round?.duel
  const host = snapshot.duel
  // Dès que `expected` change, le jeton est périmé (sinon un jugement suivi d'une annulation resterait bloqué).
  if (sent !== null && host && sent !== host.expected) setSent(null)
  if (!round || !duel || !host) return null

  const name = (id: string | null) => snapshot.teams.find((t) => t.id === id)?.name ?? '?'
  const ctl = duelControls({ status: round.status, expected: host.expected, sent, busy: busy === KEY })

  if (!ctl.visible) {
    const winner = duel.winnerTeamId
    return (
      <section className="rounded-2xl bg-white/10 p-4" aria-label="Duel">
        <p className="text-2xl font-bold">{winner ? `L'équipe ${name(winner)} remporte le duel` : 'Pas de gagnant'}</p>
      </section>
    )
  }

  const expected = host.expected
  const send = (cmd: DuelCommand) => {
    setSent(expected)
    setConfirmFor(null)
    // En cas d'échec, réactiver les boutons pour permettre de réessayer.
    void run(KEY, cmd).then((ok) => { if (!ok) setSent(null) })
  }
  const confirming = confirmFor === expected

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/10 p-4" aria-label="Duel">
      <p className="text-xl font-bold">Au tour de {name(duel.turnTeamId)}</p>

      {duel.exhausted ? (
        <p className="rounded-xl bg-black/30 p-3 text-lg">Plus d&apos;items : passe à l&apos;étape suivante ou corrige les scores à la main.</p>
      ) : host.faces ? (
        <>
          <ul className="grid grid-cols-2 gap-2">
            {host.faces.map((f) => (
              <li key={f.index} className="contents">
                <button
                  type="button"
                  disabled={!ctl.canJudge || f.cited}
                  onClick={() => send({ type: 'duelJudge', ok: true, face: f.index, expected })}
                  className={`${btn} min-w-0 truncate bg-emerald-700 px-2`}
                >
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={!ctl.canJudge}
            onClick={() => send({ type: 'duelJudge', ok: false, expected })}
            className={`${btn} bg-red-700`}
          >
            ❌ Raté (répétition, absent, oubli)
          </button>
        </>
      ) : (
        <>
          {host.prompt ? <p className="whitespace-pre-line break-words text-center text-4xl font-bold">{host.prompt}</p> : null}
          <div className="flex gap-3">
            <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: true, expected })} className={`${btn} flex-1 bg-emerald-700`}>
              ✅ Correct
            </button>
            <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: false, expected })} className={`${btn} flex-1 bg-red-700`}>
              ❌ Raté
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        disabled={!ctl.canUndo}
        onClick={() => (confirming ? send({ type: 'duelUndo', expected }) : setConfirmFor(expected))}
        className="min-h-14 rounded-2xl border-2 border-white/40 text-lg font-bold disabled:opacity-40"
      >
        {confirming ? 'Confirmer l’annulation ?' : 'Annuler le dernier jugement'}
      </button>
    </section>
  )
}
