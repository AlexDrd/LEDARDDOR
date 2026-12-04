'use client'

import { useState } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'

const GOLD = '#B8864B'

export function PlayerAnswer({ view, round, myTeamAnswer, onAnswer }: PlayerAnswerProps) {
  const data = view.data as { a?: { name: string }; b?: { name: string } }
  const deadline = round?.team?.deadline ?? null
  const left = useRemaining(deadline)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closed = round?.status !== 'open' || left === 0
  // Le choix en cours d'envoi l'emporte ; il est effacé quand le snapshot le confirme (ou en cas d'erreur).
  const choice = pending ?? myTeamAnswer

  // Ajustement pendant le rendu (pas d'effet) : le snapshot confirme le choix -> on efface le pending.
  if (pending !== null && myTeamAnswer === pending) setPending(null)

  async function pick(letter: 'A' | 'B') {
    setError(null)
    setPending(letter)
    try {
      await onAnswer(letter)
    } catch (e) {
      setPending(null)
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
