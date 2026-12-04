import { useState } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'
import { useTick } from '@/client/useTick'
import { parseGuess } from './definition'
import { cleanGuessInput, euro, lastGuesses, verdictArrow, verdictLabel } from './view-logic'

export function PlayerAnswer({ code, round, myTeamId, teams, onAnswer }: PlayerAnswerProps) {
  const turn = round?.turn
  const left = useRemaining(turn?.deadline ?? null)
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const mine = !!turn && turn.teamId === myTeamId
  const expired = left === 0
  // Les phones de l'équipe qui a la main relancent aussi `tick` (indépendant de la télé et de la télécommande).
  useTick(code, mine && round?.status === 'open' ? (turn?.deadline ?? null) : null)
  // Nouveau tour (échéance changée) : plus de confirmation en attente ; si c'est mon tour, plus d'ancienne erreur.
  const dl = turn?.deadline ?? null
  const [seen, setSeen] = useState({ dl, mine })
  if (seen.dl !== dl || seen.mine !== mine) {
    setSeen({ dl, mine })
    if (confirm !== null) setConfirm(null)
    if (seen.dl !== dl && mine) setError(null)
  }
  if (!mine && confirm !== null) setConfirm(null)

  const current = teams.find((t) => t.id === turn?.teamId)
  const recent = lastGuesses(turn?.history ?? [], 5)

  function propose() {
    const value = parseGuess(cleanGuessInput(text))
    if (value === null) {
      setError('Prix invalide : entre un nombre entier.')
      return
    }
    setError(null)
    setConfirm(value)
  }

  async function send() {
    if (confirm === null || busy) return
    setBusy(true)
    setError(null)
    try {
      await onAnswer(String(confirm))
      setText('')
      setConfirm(null)
    } catch (e) {
      setConfirm(null)
      setError(e instanceof Error && e.message ? e.message : 'Envoi impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  const btn = 'min-h-14 w-full rounded-2xl text-xl font-bold disabled:opacity-40'
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Countdown remaining={left} className="text-3xl font-bold tabular-nums text-[#B8864B]" />
      {mine ? (
        confirm === null ? (
          <form className="flex w-full flex-col gap-3" onSubmit={(e) => { e.preventDefault(); propose() }}>
            <p className="text-center text-xl font-bold">C&apos;est à ton équipe de jouer !</p>
            <label htmlFor="guess" className="sr-only">Prix total proposé</label>
            <input
              id="guess"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Prix total en €"
              className="w-full rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-5 py-4 text-center text-2xl focus:outline-none"
            />
            <button type="submit" disabled={expired || text.trim() === ''} className={`${btn} bg-[#B8864B] text-[#1F2F3A]`}>Proposer</button>
          </form>
        ) : (
          <div className="flex w-full flex-col gap-3">
            <p className="text-center text-2xl font-bold">Confirmer {euro(confirm)} ?</p>
            <button type="button" disabled={busy || expired} onClick={() => void send()} className={`${btn} bg-[#B8864B] text-[#1F2F3A]`}>Confirmer</button>
            <button type="button" disabled={busy} onClick={() => setConfirm(null)} className={`${btn} border-2 border-white/30`}>Modifier</button>
          </div>
        )
      ) : (
        <p className="text-center text-xl font-bold" style={{ color: current?.color }}>
          {current ? `Au tour de l\u2019équipe ${current.name}` : 'Patiente un instant…'}
        </p>
      )}
      <p role="status" className="min-h-6 text-center text-lg font-semibold text-red-300">{error}</p>
      {recent.length > 0 ? (
        <ul className="flex w-full flex-col gap-1">
          {recent.map((g, i) => {
            const t = teams.find((x) => x.id === g.teamId)
            return (
              <li key={`${turn?.history.length}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-[#2a3d4a] px-3 py-2 text-base">
                <span className="min-w-0 truncate font-bold" style={{ color: t?.color }}>{t?.name ?? '?'}</span>
                <span className="shrink-0 tabular-nums">{euro(g.value)} · {verdictLabel(g.verdict)} {verdictArrow(g.verdict)}</span>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
