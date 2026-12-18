'use client'

import { useState } from 'react'
import { useAmbiancePictures } from '@/client/ambiance'
import { REACTIONS, REACTION_GAP_MS, type ReactionSlot } from '@/lib/ambiance'

/** Une fois la réponse tombée : un appui, et la réaction vole sur la télé. */
export function ReactionBar({ code, token }: { code: string; token: string }) {
  const pictures = useAmbiancePictures()
  const [resting, setResting] = useState(false)
  const [sent, setSent] = useState<{ slot: ReactionSlot; n: number } | null>(null)

  function react(slot: ReactionSlot) {
    if (resting) return
    setResting(true)
    setTimeout(() => setResting(false), REACTION_GAP_MS)
    setSent((s) => ({ slot, n: (s?.n ?? 0) + 1 }))
    navigator.vibrate?.(20)
    // Décoratif : une réaction perdue ne mérite pas de message d'erreur.
    void fetch(`/api/games/${code}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, reaction: slot }),
    }).catch(() => {})
  }

  return (
    <section aria-label="Réagir sur la télé" className="flex w-full max-w-sm flex-col items-center gap-2">
      <p className="text-sm tracking-[0.2em] text-gold-light">RÉAGIR SUR LA TÉLÉ</p>
      <div className="grid w-full grid-cols-3 gap-3">
        {REACTIONS.filter((r) => r.emoji || pictures[r.slot]).map((r) => (
          <button
            key={r.slot}
            type="button"
            aria-label={r.label}
            aria-disabled={resting}
            onClick={() => react(r.slot)}
            className={`flex h-24 items-center justify-center rounded-2xl border-2 border-gold/60 bg-black/30 transition-opacity active:scale-90 ${resting ? 'opacity-50' : ''}`}
          >
            <span key={sent?.slot === r.slot ? sent.n : 0} className={sent?.slot === r.slot ? 'react-pop' : ''}>
              {pictures[r.slot] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pictures[r.slot]} alt="" className="h-20 w-auto max-w-full object-contain" />
              ) : (
                <span className="text-5xl leading-none">{r.emoji}</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
