import { describe, expect, it } from 'vitest'
import { castOutcome, castUrl, shouldSwitch } from '@/client/cast'

describe('castUrl', () => {
  it('écran de la soirée, lancé sans clic', () => {
    expect(castUrl('https://x.app', 'ABCD')).toBe('https://x.app/ecran/ABCD?cast=1')
  })
  it('code encodé', () => expect(castUrl('https://x.app', 'A B')).toBe('https://x.app/ecran/A%20B?cast=1'))
})

describe('castOutcome', () => {
  it('fenêtre de choix fermée sans choisir : annulé', () => {
    expect(castOutcome('NotAllowedError')).toBe('cancelled')
    expect(castOutcome('AbortError')).toBe('cancelled')
  })
  it('aucune télé compatible trouvée', () => expect(castOutcome('NotFoundError')).toBe('no-device'))
  it('autre erreur : échec', () => expect(castOutcome('OperationError')).toBe('failed'))
})

describe('shouldSwitch (page /tv)', () => {
  it('nouvelle soirée différente de celle affichée : on bascule', () => expect(shouldSwitch('B', 'A')).toBe(true))
  it('même soirée (déjà suivie par l’écran) : on ne recharge pas', () => expect(shouldSwitch('A', 'A')).toBe(false))
  it('plus aucune soirée ouverte : on garde l’écran affiché (podium)', () => expect(shouldSwitch(null, 'A')).toBe(false))
  it('première soirée trouvée', () => expect(shouldSwitch('A', null)).toBe(true))
})
