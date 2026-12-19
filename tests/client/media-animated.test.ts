import { describe, expect, it } from 'vitest'
import { isAnimated, resizeImage } from '@/client/media'

/** En-tête d'un WebP étendu ; `flags` : 0x02 = animation, 0x10 = transparence. */
const webp = (chunk: string, flags: number) => {
  const b = new Uint8Array(40)
  b.set(new TextEncoder().encode(`RIFF....WEBP${chunk}`))
  b[20] = flags
  return new Blob([b], { type: 'image/webp' })
}

describe('images animées importées', () => {
  it('GIF et WebP animés reconnus, les autres non', async () => {
    expect(await isAnimated(new Blob(['GIF89a'], { type: 'image/gif' }))).toBe(true)
    expect(await isAnimated(webp('VP8X', 0x12))).toBe(true)
    expect(await isAnimated(webp('VP8X', 0x10))).toBe(false)
    expect(await isAnimated(webp('VP8 ', 0x02))).toBe(false)
    expect(await isAnimated(new Blob(['x'], { type: 'image/jpeg' }))).toBe(false)
  })
  it('un WebP animé part tel quel, jamais aplati', async () => {
    const file = webp('VP8X', 0x02)
    expect(await resizeImage(file, 800)).toBe(file)
  })
})
