'use client'

import { useEffect, useState } from 'react'
import { euro } from './view-logic'

const DURATION_MS = 2400

/**
 * Montant qui défile de 0 jusqu'à `value` (ralentit à l'approche, façon compteur de jeu télé).
 * `animate` n'est lu qu'au montage : à un rechargement en cours de détail, le total s'affiche directement.
 */
export function CountUp({ value, animate, className }: { value: number; animate: boolean; className?: string }) {
  const [once] = useState(animate)
  const [shown, setShown] = useState(once ? 0 : value)

  useEffect(() => {
    if (!once) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduced ? 1 : DURATION_MS
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setShown(Math.round(value * (1 - Math.pow(1 - t, 4))))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [once, value])

  return <span className={className}>{euro(once ? shown : value)}</span>
}
