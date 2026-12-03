'use client'

import { useEffect, useRef, useState } from 'react'
import { mergeSnapshot, type PublicSnapshot } from '@/engine/snapshot'
import { getSupabaseBrowser } from './supabase-browser'

export function useGameChannel<T extends PublicSnapshot>(opts: {
  topic: string
  fetchSnapshot: () => Promise<T>
  extraTopic?: { topic: string; onEvent: (event: string, payload: unknown) => void }
}): T | null {
  const [snapshot, setSnapshot] = useState<T | null>(null)
  const optsRef = useRef(opts)
  useEffect(() => {
    optsRef.current = opts
  })
  const { topic } = opts
  const extra = opts.extraTopic?.topic

  useEffect(() => {
    let alive = true
    const supabase = getSupabaseBrowser()
    const refetch = () => {
      optsRef.current.fetchSnapshot().then(
        (s) => alive && setSnapshot((prev) => mergeSnapshot(prev, s)),
        () => undefined,
      )
    }
    refetch()

    // À chaque (re)connexion du canal : on rattrape les diffusions manquées.
    const channel = supabase
      .channel(topic)
      .on('broadcast', { event: 'snapshot' }, ({ payload }: { payload: unknown }) => {
        if (alive) setSnapshot((prev) => mergeSnapshot(prev, payload as T))
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') refetch()
      })

    const extraChannel = extra
      ? supabase
          .channel(extra)
          .on('broadcast', { event: 'attempt' }, ({ payload }: { payload: unknown }) => {
            optsRef.current.extraTopic?.onEvent('attempt', payload)
            refetch()
          })
          .on('broadcast', { event: 'changed' }, ({ payload }: { payload: unknown }) => {
            optsRef.current.extraTopic?.onEvent('changed', payload)
            refetch()
          })
          .subscribe()
      : null

    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      void supabase.removeChannel(channel)
      if (extraChannel) void supabase.removeChannel(extraChannel)
    }
  }, [topic, extra])

  return snapshot
}
