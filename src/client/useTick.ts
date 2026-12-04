'use client'

import { useEffect, useRef } from 'react'
import { serverTime } from './clock'
import { nextTickDelay } from '@/formats/juste-prix/view-logic'

/**
 * Appelle `POST /api/games/[code]/tick` quand l'échéance du tour est dépassée (heure serveur estimée),
 * puis réessaie toutes les 2 s tant que l'instantané montre la même échéance. Un seul appel en vol.
 */
export function useTick(code: string, deadline: number | null): void {
  const inFlight = useRef(false)
  useEffect(() => {
    if (deadline === null) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let lastAttempt: number | null = null
    const schedule = () => {
      if (stopped) return
      const delay = nextTickDelay(deadline, serverTime(), lastAttempt)
      if (delay === null) return
      timer = setTimeout(async () => {
        if (stopped) return
        lastAttempt = serverTime()
        if (!inFlight.current) {
          inFlight.current = true
          try {
            await fetch(`/api/games/${code}/tick`, { method: 'POST', cache: 'no-store' })
          } catch {}
          inFlight.current = false
        }
        schedule()
      }, delay)
    }
    schedule()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [code, deadline])
}
