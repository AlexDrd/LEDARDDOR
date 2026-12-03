import { describe, it, expect } from 'vitest'
import { validateQuestionContent } from '@/formats/registry'
import type { SwapFaceContent } from '@/formats/swap-face/definition'

const valid: SwapFaceContent = {
  personA: { first: 'Lionel', last: 'Messi' },
  personB: { first: 'Vladimir', last: 'Putin' },
  swappedNames: ['Lionel PUTIN', 'Vladimir MESSI'],
  swapImages: ['a.jpg'],
  originalImages: ['b.jpg', 'c.jpg'],
}

describe('validateQuestionContent', () => {
  it('accepte un contenu Swap Face valide', () => {
    expect(validateQuestionContent('swap-face', valid)).toEqual({ ok: true })
  })
  it('refuse un contenu sans originalImages avec un message', () => {
    const { originalImages: _o, ...rest } = valid
    void _o
    const r = validateQuestionContent('swap-face', rest)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.length).toBeGreaterThan(0)
      expect(r.errors.join(' ')).toContain('originalImages')
    }
  })
})
