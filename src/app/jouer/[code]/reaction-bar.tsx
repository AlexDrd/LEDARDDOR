'use client'

import { useEffect, useRef, useState } from 'react'
import { useAmbiancePictures } from '@/client/ambiance'
import { REACTIONS, REACTION_BURST, REACTION_GAP_MS, type ReactionSlot } from '@/lib/ambiance'

/** Une fois la réponse tombée : un appui, et la réaction vole sur la télé, sans dire de qui elle vient. Appuyer en rafale est permis. */
export function ReactionBar({ code, token }: { code: string; token: string }) {
  const pictures = useAmbiancePictures()
  const shown = REACTIONS.filter((r) => r.emoji || pictures[r.slot])
  // Plus il y en a, plus elles sont petites : tout reste sous le pouce, presque sans faire défiler.
  const size = shown.length > 12
    ? { grid: 'grid-cols-5 gap-1.5', button: 'h-16', image: 'h-12', emoji: 'text-3xl' }
    : shown.length > 6
      ? { grid: 'grid-cols-4 gap-2', button: 'h-20', image: 'h-16', emoji: 'text-4xl' }
      : { grid: 'grid-cols-3 gap-3', button: 'h-24', image: 'h-20', emoji: 'text-5xl' }
  const [sent, setSent] = useState<{ slot: ReactionSlot; n: number } | null>(null)

  // Rafale : le premier appui part tout de suite, les suivants sont groupés (une requête par appui étoufferait le réseau).
  const waiting = useRef(new Map<ReactionSlot, number>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  function flush() {
    timer.current = null
    if (waiting.current.size === 0) return
    const taps = [...waiting.current].map(([reaction, n]) => ({ reaction, n }))
    waiting.current.clear()
    timer.current = setTimeout(flush, REACTION_GAP_MS)
    // Décoratif : une réaction perdue ne mérite pas de message d'erreur.
    void fetch(`/api/games/${code}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, taps }),
    }).catch(() => {})
  }

  function react(slot: ReactionSlot) {
    waiting.current.set(slot, Math.min(REACTION_BURST, (waiting.current.get(slot) ?? 0) + 1))
    setSent((s) => ({ slot, n: (s?.n ?? 0) + 1 }))
    navigator.vibrate?.(20)
    if (!timer.current) flush()
  }

  return (
    <section aria-label="Réagir sur la télé" className="flex w-full max-w-sm flex-col items-center gap-2">
      <p className="text-sm tracking-[0.2em] text-gold-light">RÉAGIR SUR LA TÉLÉ</p>
      <div className={`grid w-full ${size.grid}`}>
        {shown.map((r) => (
          <button
            key={r.slot}
            type="button"
            aria-label={r.label}
            onClick={() => react(r.slot)}
            className={`flex ${size.button} touch-manipulation select-none items-center justify-center rounded-2xl border-2 border-gold/60 bg-black/30 active:scale-90`}
          >
            <span key={sent?.slot === r.slot ? sent.n : 0} className={sent?.slot === r.slot ? 'react-pop' : ''}>
              {pictures[r.slot] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pictures[r.slot]} alt="" className={`${size.image} w-auto max-w-full object-contain`} />
              ) : (
                <span className={`${size.emoji} leading-none`}>{r.emoji}</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
