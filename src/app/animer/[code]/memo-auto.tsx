'use client'

import { useEffect, useRef } from 'react'
import { useRemaining } from '@/components/Countdown'
import type { HostSnapshot } from '@/engine/snapshot'

export type MemoCommand = { type: 'nextFrom'; index: number; step: number }

/** Grille de visages, étape de mémorisation : heure serveur de fin, sinon null. */
export function memoDeadline(snapshot: Pick<HostSnapshot, 'phase' | 'current'>): number | null {
  const cur = snapshot.current
  const data = cur?.view?.data as { variant?: string; seconds?: number } | undefined
  if (snapshot.phase !== 'playing' || !cur || cur.view?.format !== 'duel' || data?.variant !== 'visages' || cur.step !== 1) return null
  return cur.stepStartedAt !== null && data.seconds ? cur.stepStartedAt + data.seconds * 1000 : null
}

/**
 * Télécommande : pendant la mémorisation, le temps restant ; à la fin, l'appli passe d'elle-même au duel
 * (une seule fois : le serveur ignore l'envoi si la partie a déjà bougé).
 */
export function MemoAuto({ snapshot, run }: {
  snapshot: Pick<HostSnapshot, 'phase' | 'current' | 'position'>
  run: (key: string, cmd: MemoCommand) => Promise<boolean>
}) {
  const deadline = memoDeadline(snapshot)
  const left = useRemaining(deadline)
  const index = snapshot.position - 1
  const token = deadline === null ? null : `${index}:${deadline}`
  const sentFor = useRef<string | null>(null)
  useEffect(() => {
    if (token === null || left !== 0 || sentFor.current === token) return
    sentFor.current = token
    // Échec (réseau) : l'animateur appuie sur Suivant (le bouton reste disponible).
    void run('next', { type: 'nextFrom', index, step: 1 }).then((ok) => { if (!ok) sentFor.current = null })
  }, [token, left, index, run])

  if (deadline === null) return null
  return (
    <section className="flex items-center gap-4 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Mémorisation">
      <span className="gold-text font-display text-4xl font-black tabular-nums">{left ?? '…'} s</span>
      <p className="text-base leading-snug text-cream/80">
        {left === 0 ? 'Place au duel…' : 'Mémorisation en cours. Le duel s’affiche tout seul à la fin du temps.'}
      </p>
    </section>
  )
}
