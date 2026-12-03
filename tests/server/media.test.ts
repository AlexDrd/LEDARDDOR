import { describe, it, expect } from 'vitest'
import { MAX_UPLOAD_BYTES, validateUpload } from '@/server/media'

describe('validateUpload', () => {
  it.each([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif']])(
    'accepte %s', (type, ext) => expect(validateUpload(type, 1000)).toEqual({ ok: true, ext }))
  it('accepte exactement 4 Mo', () => expect(validateUpload('image/png', 4 * 1024 * 1024).ok).toBe(true))
  it('refuse au-delà de 4 Mo', () => {
    expect(MAX_UPLOAD_BYTES).toBe(4 * 1024 * 1024)
    const r = validateUpload('image/png', MAX_UPLOAD_BYTES + 1)
    expect(r.ok).toBe(false)
  })
  it('refuse les autres types et les fichiers vides', () => {
    expect(validateUpload('application/pdf', 10).ok).toBe(false)
    expect(validateUpload('image/svg+xml', 10).ok).toBe(false)
    expect(validateUpload('', 10).ok).toBe(false)
    expect(validateUpload('image/png', 0).ok).toBe(false)
  })
})
