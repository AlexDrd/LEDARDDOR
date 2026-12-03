import { describe, it, expect } from 'vitest'
import { computeScores } from '@/engine/scores'

describe('computeScores', () => {
  it('additionne les événements, équipes sans point à 0', () =>
    expect(
      computeScores(['a', 'b'], [
        { teamId: 'a', points: 1 },
        { teamId: 'a', points: 2 },
        { teamId: 'a', points: -1 },
      ]),
    ).toEqual({ a: 2, b: 0 }))
})
