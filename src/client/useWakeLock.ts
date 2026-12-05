'use client'

import { useEffect } from 'react'

/** Garde l'écran allumé tant que la page est visible (API Screen Wake Lock ; sans effet si non prise en charge). */
export function useWakeLock(enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const l = await navigator.wakeLock.request('screen')
        if (cancelled) void l.release()
        else lock = l
      } catch {
        // Refus (batterie faible, onglet masqué) : on réessaiera au prochain retour au premier plan.
      }
    }
    void acquire()
    // Le verrou est relâché quand l'onglet passe en arrière-plan : on le reprend au retour.
    document.addEventListener('visibilitychange', acquire)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [enabled])
}
