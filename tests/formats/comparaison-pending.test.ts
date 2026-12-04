import { describe, expect, it } from 'vitest'
import { pendingSettled, type Pending } from '@/formats/comparaison/PlayerAnswer'

const p = (over: Partial<Pending> = {}): Pending => ({ id: 1, letter: 'A', resolved: true, base: null, ...over })

describe('pendingSettled (choix en cours d’envoi sur le téléphone)', () => {
  it('pendant l’envoi, le choix local l’emporte toujours', () => {
    expect(pendingSettled(p({ resolved: false }), 'B')).toBe(false)
    expect(pendingSettled(p({ resolved: false }), 'A')).toBe(false)
  })
  it('envoi résolu : l’instantané qui confirme le choix le remplace', () => {
    expect(pendingSettled(p(), 'A')).toBe(true)
  })
  it('envoi résolu : un coéquipier choisit B juste après -> on suit l’instantané', () => {
    expect(pendingSettled(p({ base: 'A' }), 'B')).toBe(true)
    expect(pendingSettled(p({ base: null }), 'B')).toBe(true)
  })
  it('envoi résolu sans nouvel instantané : on attend (délai de secours)', () => {
    expect(pendingSettled(p({ base: 'B' }), 'B')).toBe(false)
    expect(pendingSettled(p({ base: null }), null)).toBe(false)
  })
})
