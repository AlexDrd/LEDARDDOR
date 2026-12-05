'use client'

import { useEffect, useState } from 'react'
import type { HostSnapshot } from '@/engine/snapshot'
import { decisiveElimination, duelControls } from './view-logic'

export type DuelCommand =
  | { type: 'duelJudge'; ok: boolean; face?: number; expected: number }
  | { type: 'duelUndo'; expected: number }

const KEY = 'duel'
const CONFIRM_MS = 4000
const btn = 'min-h-16 rounded-2xl text-xl font-bold disabled:opacity-40 active:brightness-90'

export function RemotePanel({ snapshot, busy, run, onPending }: {
  snapshot: HostSnapshot
  busy: string | null
  run: (key: string, cmd: DuelCommand) => Promise<boolean>
  /** Vrai tant qu'une commande du duel est en vol (la navigation est alors bloquée). */
  onPending?: (pending: boolean) => void
}) {
  const itemId = snapshot.current?.itemId ?? null
  // Dernier envoi (élément + `expected`) : les boutons restent bloqués tant que l'instantané ne l'a pas fait avancer.
  const [sentToken, setSentToken] = useState<{ itemId: string | null; expected: number } | null>(null)
  // Confirmation d'annulation, valable pour un seul `expected` et 4 s.
  const [confirmFor, setConfirmFor] = useState<{ expected: number; what: 'undo' | 'fail' } | null>(null)
  const sent = sentToken && sentToken.itemId === itemId ? sentToken.expected : null

  useEffect(() => {
    if (confirmFor === null) return
    const id = setTimeout(() => setConfirmFor(null), CONFIRM_MS)
    return () => clearTimeout(id)
  }, [confirmFor])

  const round = snapshot.current?.kind === 'question' ? snapshot.current.round : null
  const duel = round?.duel
  const host = snapshot.duel
  // Dès que `expected` change, le jeton est périmé (sinon un jugement suivi d'une annulation resterait bloqué).
  if (sentToken && host && (sentToken.itemId !== itemId || sentToken.expected !== host.expected)) setSentToken(null)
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
    setSentToken({ itemId, expected })
    setConfirmFor(null)
    onPending?.(true)
    // En cas d'échec, réactiver les boutons pour permettre de réessayer.
    void run(KEY, cmd).then((ok) => { if (!ok) setSentToken(null) }).finally(() => onPending?.(false))
  }
  const confirming = confirmFor?.expected === expected && confirmFor.what === 'undo'
  // ❌ qui laisserait une seule équipe en vie : second appui nécessaire.
  const decisive = decisiveElimination(duel, false)
  const failing = decisive !== null && confirmFor?.expected === expected && confirmFor.what === 'fail'
  const fail = () => {
    if (decisive !== null && !failing) setConfirmFor({ expected, what: 'fail' })
    else send({ type: 'duelJudge', ok: false, expected })
  }
  const failLabel = (base: string) => (failing ? `Confirmer : l’équipe ${name(decisive)} serait éliminée ?` : base)
  const faces = host.faces ? [...host.faces].sort((a, b) => a.name.localeCompare(b.name, 'fr')) : null
  const allCited = !!faces && faces.every((f) => f.cited)

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/10 p-4" aria-label="Duel">
      <p className="text-xl font-bold">Au tour de {name(duel.turnTeamId)}</p>

      {duel.exhausted ? (
        <p className="rounded-xl bg-black/30 p-3 text-lg">Plus d&apos;items : passe à l&apos;étape suivante ou corrige les scores à la main.</p>
      ) : faces ? (
        <>
          {allCited ? <p className="rounded-xl bg-black/30 p-3 text-lg">Tous les visages ont été cités : seul ❌ reste possible.</p> : null}
          <button
            type="button"
            disabled={!ctl.canJudge}
            onClick={fail}
            className={`${btn} sticky top-20 z-10 bg-red-700`}
          >
            {failLabel('❌ Raté (répétition, absent, oubli)')}
          </button>
          <ul className="grid grid-cols-2 gap-2">
            {faces.map((f) => (
              <li key={f.index} className="contents">
                <button
                  type="button"
                  disabled={!ctl.canJudge || f.cited}
                  onClick={() => send({ type: 'duelJudge', ok: true, face: f.index, expected })}
                  className={`${btn} min-w-0 bg-emerald-700 px-2 text-lg`}
                >
                  <span className="line-clamp-2 break-words">{f.cited ? '✓ ' : ''}{f.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {host.prompt ? <p className="whitespace-pre-line break-words text-center text-4xl font-bold">{host.prompt}</p> : null}
          <div className="flex gap-3">
            <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: true, expected })} className={`${btn} flex-1 bg-emerald-700`}>
              ✅ Correct
            </button>
            <button type="button" disabled={!ctl.canJudge} onClick={fail} className={`${btn} flex-1 bg-red-700`}>
              {failLabel('❌ Raté')}
            </button>
          </div>
        </>
      )}

      <button
        type="button"
        disabled={!ctl.canUndo}
        onClick={() => (confirming ? send({ type: 'duelUndo', expected }) : setConfirmFor({ expected, what: 'undo' }))}
        className="min-h-14 rounded-2xl border-2 border-white/40 text-lg font-bold disabled:opacity-40"
      >
        {confirming ? 'Confirmer l’annulation ?' : 'Annuler le dernier jugement'}
      </button>
    </section>
  )
}
