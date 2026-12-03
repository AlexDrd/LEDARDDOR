import { describe, it, expect } from 'vitest'
import { generateGameCode } from '@/lib/codes'

describe('smoke', () => {
  it('expose generateGameCode', () => {
    expect(typeof generateGameCode).toBe('function')
  })
})
