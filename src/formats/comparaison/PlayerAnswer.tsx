'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'

const GOLD = '#B8864B'
/** Délai de secours : sans nouvel instantané, l'état « envoi en cours » retombe quand même. */
const PENDING_FALLBACK_MS = 2000

/**
 * Choix en cours d'envoi. `resolved` : la requête a répondu ; `base` : réponse d'équipe connue à ce moment-là.
 * Tant que l'envoi n'est pas résolu, ce choix l'emporte sur l'instantané.
 */
export interface Pending { id: number; letter: 'A' | 'B'; resolved: boolean; base: string | null }

/**
 * Vrai quand l'état « envoi en cours » doit retomber : envoi résolu ET instantané qui confirme le choix
 * ou qui a changé depuis (ex. un coéquipier a choisi l'autre lettre juste après). Pendant l'envoi : faux.
 */
export function pendingSettled(p: Pending, myTeamAnswer: string | null): boolean {
  return p.resolved && (myTeamAnswer === p.letter || myTeamAnswer !== p.base)
}

export function PlayerAnswer({ view, round, myTeamAnswer, onAnswer }: PlayerAnswerProps) {
  const data = view.data as { a?: { name: string }; b?: { name: string } }
  const deadline = round?.team?.deadline ?? null
  const left = useRemaining(deadline)
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closed = round?.status !== 'open' || left === 0

  // Dernière réponse d'équipe vue (lue après la résolution de l'envoi, hors rendu).
  const latestAnswer = useRef(myTeamAnswer)
  useEffect(() => {
    latestAnswer.current = myTeamAnswer
  }, [myTeamAnswer])
  const seq = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  // Ajustement pendant le rendu (pas d'effet) : l'instantané reprend la main.
  if (pending && pendingSettled(pending, myTeamAnswer)) setPending(null)

  const choice = pending ? pending.letter : myTeamAnswer

  async function pick(letter: 'A' | 'B') {
    const id = ++seq.current
    if (timer.current) clearTimeout(timer.current)
    setError(null)
    setPending({ id, letter, resolved: false, base: null })
    try {
      await onAnswer(letter)
      setPending((p) => (p?.id === id ? { ...p, resolved: true, base: latestAnswer.current } : p))
      timer.current = setTimeout(() => setPending((p) => (p?.id === id ? null : p)), PENDING_FALLBACK_MS)
    } catch (e) {
      setPending((p) => (p?.id === id ? null : p))
      setError(e instanceof Error && e.message ? e.message : 'Envoi impossible, réessaie.')
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Countdown remaining={left} className="text-3xl font-bold tabular-nums text-[#B8864B]" />
      {(['A', 'B'] as const).map((letter) => {
        const side = letter === 'A' ? data.a : data.b
        const mine = choice === letter
        return (
          <button
            key={letter}
            type="button"
            disabled={closed}
            onClick={() => pick(letter)}
            className="w-full rounded-2xl border-4 bg-[#2a3d4a] px-5 py-8 text-2xl font-bold text-white disabled:opacity-60"
            style={{ borderColor: mine ? GOLD : 'transparent' }}
          >
            {letter} · {side?.name}
            {mine ? <span className="mt-1 block text-base font-semibold text-[#B8864B]">Choix de ton équipe</span> : null}
          </button>
        )
      })}
      <p role="status" className="min-h-7 text-center text-lg font-semibold text-[#B8864B]">{error}</p>
    </div>
  )
}
