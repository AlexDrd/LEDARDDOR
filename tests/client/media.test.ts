import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mediaUrl } from '@/client/media'

describe('mediaUrl', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co'))
  afterEach(() => vi.unstubAllEnvs())

  it('pointe vers le bucket public media', () => {
    expect(mediaUrl('abc.jpg')).toBe('https://x.supabase.co/storage/v1/object/public/media/abc.jpg')
  })
  it('encode chaque segment', () => {
    expect(mediaUrl('a b/é.png')).toBe('https://x.supabase.co/storage/v1/object/public/media/a%20b/%C3%A9.png')
  })
})
