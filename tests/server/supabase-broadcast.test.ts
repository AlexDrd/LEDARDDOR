import { existsSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { SupabaseBroadcaster } from '@/server/broadcaster'

if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

describe.runIf(process.env.SUPABASE_TEST === '1')('SupabaseBroadcaster (réel)', () => {
  it('un client anon abonné reçoit la diffusion envoyée par le serveur', async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
    const topic = 'game:TEST' + crypto.randomUUID().slice(0, 8)
    const received = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('aucune diffusion reçue')), 8000)
      anon
        .channel(topic)
        .on('broadcast', { event: 'snapshot' }, ({ payload }: { payload: unknown }) => {
          clearTimeout(timer)
          resolve(payload)
        })
        .subscribe(async (status: string) => {
          if (status === 'SUBSCRIBED') {
            await new SupabaseBroadcaster(url, process.env.SUPABASE_SERVICE_ROLE_KEY!).send(topic, 'snapshot', { version: 7 })
          }
        })
    })
    try {
      expect(await received).toEqual({ version: 7 })
    } finally {
      await anon.removeAllChannels()
    }
  })
})
