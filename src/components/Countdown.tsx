'use client'

import { useEffect, useState } from 'react'
import { serverTime } from '@/client/clock'

/** Secondes restantes, arrondies au supérieur, jamais négatives. */
export function remainingSeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}

/** Hook partagé : null sans échéance, sinon les secondes restantes en heure serveur (mises à jour ~4 fois par seconde). */
export function useRemaining(deadline: number | null): number | null {
  const [now, setNow] = useState(serverTime)
  useEffect(() => {
    if (deadline === null) return
    const tick = () => setNow(serverTime())
    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [deadline])
  return deadline === null ? null : remainingSeconds(deadline, now)
}

export function Countdown({ deadline, remaining, className }: { deadline?: number | null; remaining?: number | null; className?: string }) {
  // `remaining` (déjà calculé par useRemaining) évite un second intervalle.
  const own = useRemaining(remaining === undefined ? (deadline ?? null) : null)
  const left = remaining === undefined ? own : remaining
  if (left === null) return null
  return (
    <p role="timer" className={className ?? 'text-5xl font-bold tabular-nums text-[#B8864B]'}>
      {left > 0 ? `${left} s` : 'Temps écoulé !'}
    </p>
  )
}
