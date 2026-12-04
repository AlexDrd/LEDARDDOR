'use client'

import { useEffect, useRef, useState } from 'react'
import type { PublicSnapshot } from '@/engine/snapshot'
import { syncServerClock } from './clock'
import { createRefetcher } from './refetcher'
import { getSupabaseBrowser } from './supabase-browser'

const SAFETY_POLL_MS = 15000

/**
 * Les diffusions Realtime sont publiques donc NON FIABLES : leur contenu n'est jamais mis en état.
 * Elles ne servent que de signal pour rappeler `fetchSnapshot` (point d'accès propre à l'audience).
 * Seuls les instantanés récupérés sont fusionnés (version la plus haute gagne).
 */
export function useGameChannel<T extends PublicSnapshot>(opts: {
  topic: string
  fetchSnapshot: () => Promise<T>
  extraTopic?: { topic: string; onEvent: (event: string, payload: unknown) => void }
  /** Incrémenter pour forcer un nouveau chargement (ex. après une action). */
  refreshKey?: number
  /** Faux pour une erreur permanente (pas de reprise). Par défaut : toujours réessayer. */
  shouldRetry?: (err: unknown) => boolean
}): T | null {
  const [snapshot, setSnapshot] = useState<T | null>(null)
  const optsRef = useRef(opts)
  const triggerRef = useRef<(() => void) | null>(null)
  useEffect(() => {
    optsRef.current = opts
  })
  const { topic } = opts
  const extra = opts.extraTopic?.topic

  useEffect(() => {
    let alive = true
    const supabase = getSupabaseBrowser()
    const refetcher = createRefetcher<T>(
      // Décalage d'horloge mesuré à chaque réception (même si la version est déjà connue).
      () => optsRef.current.fetchSnapshot().then((s) => {
        syncServerClock(s.serverNow)
        return s
      }),
      (merge) => {
        if (alive) setSnapshot(merge)
      },
      { shouldRetry: (e) => optsRef.current.shouldRetry?.(e) ?? true },
    )
    triggerRef.current = () => refetcher.trigger()
    refetcher.trigger()

    const channel = supabase
      .channel(topic)
      .on('broadcast', { event: 'snapshot' }, () => refetcher.trigger())
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') refetcher.trigger()
      })

    const extraChannel = extra
      ? supabase
          .channel(extra)
          .on('broadcast', { event: 'attempt' }, ({ payload }: { payload: unknown }) => {
            optsRef.current.extraTopic?.onEvent('attempt', payload)
            refetcher.trigger()
          })
          .on('broadcast', { event: 'changed' }, ({ payload }: { payload: unknown }) => {
            optsRef.current.extraTopic?.onEvent('changed', payload)
            refetcher.trigger()
          })
          .subscribe()
      : null

    const onVisible = () => {
      if (document.visibilityState === 'visible') refetcher.trigger()
    }
    document.addEventListener('visibilitychange', onVisible)
    // Filet de sécurité : les diffusions sont au mieux ; relecture lente tant que l'onglet est visible.
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refetcher.trigger()
    }, SAFETY_POLL_MS)

    return () => {
      alive = false
      refetcher.dispose()
      clearInterval(poll)
      triggerRef.current = null
      document.removeEventListener('visibilitychange', onVisible)
      void supabase.removeChannel(channel)
      if (extraChannel) void supabase.removeChannel(extraChannel)
    }
  }, [topic, extra])

  const { refreshKey } = opts
  useEffect(() => {
    if (refreshKey) triggerRef.current?.()
  }, [refreshKey])

  return snapshot
}
