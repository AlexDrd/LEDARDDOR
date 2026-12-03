import { describe, it, expect, vi, afterEach } from 'vitest'
import { SupabaseBroadcaster } from '@/server/broadcaster'

afterEach(() => vi.restoreAllMocks())

describe('SupabaseBroadcaster (au mieux)', () => {
  it('résout quand fetch rejette', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const b = new SupabaseBroadcaster('http://x', 'sb_secret_k', async () => { throw new Error('réseau') })
    await expect(b.send('t', 'e', {})).resolves.toBeUndefined()
  })
  it('résout quand fetch renvoie 500', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const b = new SupabaseBroadcaster('http://x', 'sb_secret_k', async () => new Response('', { status: 500 }))
    await expect(b.send('t', 'e', {})).resolves.toBeUndefined()
    expect(err).toHaveBeenCalled()
  })
  it('envoie apikey seul pour une clé non JWT', async () => {
    const f = vi.fn(async () => new Response('', { status: 202 }))
    await new SupabaseBroadcaster('http://x', 'sb_secret_k', f as unknown as typeof fetch).send('t', 'e', {})
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined()
  })
})
