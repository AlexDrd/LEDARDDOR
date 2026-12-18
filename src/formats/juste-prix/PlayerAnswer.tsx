import { useState, type KeyboardEvent } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'
import { TeamDot } from '@/components/TeamDot'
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

  /** Entrée gardée enfoncée : sans ça, la répétition de la touche validerait le prix sans laisser le temps de le relire. */
  function ignoreRepeat(e: KeyboardEvent) {
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
  }

  const btn = 'min-h-12 w-full rounded-2xl text-lg font-bold disabled:opacity-40'
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Countdown remaining={left} className="text-2xl font-bold tabular-nums text-gold" />
      {mine ? (
        confirm === null ? (
          <form className="flex w-full flex-col gap-3" onKeyDown={ignoreRepeat} onSubmit={(e) => { e.preventDefault(); propose() }}>
            <p className="text-center text-lg font-bold">C&apos;est à ton équipe de jouer !</p>
            <label htmlFor="guess" className="sr-only">Prix total proposé</label>
            <input
              id="guess"
              inputMode="numeric"
              autoComplete="off"
              // Après « Modifier », le prix est encore là : on peut le corriger tout de suite.
              autoFocus={text !== ''}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Prix total en €"
              className="w-full rounded-2xl border-2 border-gold bg-bordeaux px-4 py-3 text-center text-xl focus:outline-none"
            />
            <button type="submit" disabled={expired || text.trim() === ''} className={`${btn} bg-gold text-velvet`}>Proposer</button>
          </form>
        ) : (
          // Un vrai formulaire, bouton « Confirmer » sélectionné d'office : la touche Entrée valide.
          <form className="flex w-full flex-col gap-3" onKeyDown={ignoreRepeat} onSubmit={(e) => { e.preventDefault(); void send() }}>
            <p className="text-balance text-center text-lg font-bold">Confirmer <span className="whitespace-nowrap">{euro(confirm)}&nbsp;?</span></p>
            <button type="submit" autoFocus disabled={busy || expired} className={`${btn} bg-gold text-velvet`}>Confirmer</button>
            <button type="button" disabled={busy} onClick={() => setConfirm(null)} className={`${btn} border-2 border-white/30`}>Modifier</button>
          </form>
        )
      ) : (
        <p className="text-center text-lg font-bold" style={{ color: current?.color }}>
          {current ? `Au tour de l\u2019équipe ${current.name}` : 'Patiente un instant…'}
        </p>
      )}
      <p role="status" className="min-h-5 text-center text-base font-semibold text-red-300">{error}</p>
      {recent.length > 0 ? (
        <ul className="flex w-full flex-col gap-1">
          {recent.map((g, i) => {
            const t = teams.find((x) => x.id === g.teamId)
            return (
              <li key={`${turn?.history.length}-${i}`} className="flex items-center justify-between gap-2 rounded-xl bg-bordeaux px-3 py-1.5 text-sm">
                {/* La pastille, comme à la télé : un nom d'équipe serait coupé à deux lettres. */}
                <span className="flex items-center gap-2 font-bold tabular-nums">
                  {t ? <TeamDot team={t} mark={null} size="1rem" /> : null}
                  {euro(g.value)}
                </span>
                <span className="shrink-0 text-cream/80">{verdictLabel(g.verdict)} {verdictArrow(g.verdict)}</span>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
