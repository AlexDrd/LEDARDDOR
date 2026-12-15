import { describe, expect, it } from 'vitest'
import { activeEntry, focusGame, inviteMessage, PHASE_LABEL, routeCode, type OpenGame } from '@/client/organizer-menu'

const PFYQ: OpenGame = { code: 'PFYQ', phase: 'lobby' }
const ABCD: OpenGame = { code: 'ABCD', phase: 'playing' }

describe('menu organisateur : soirée mise en avant', () => {
  it('sur la télécommande d’une soirée plus ancienne, c’est elle', () => {
    expect(focusGame([PFYQ, ABCD], '/animer/ABCD')).toEqual({ focus: ABCD, others: [PFYQ] })
    expect(focusGame([PFYQ, ABCD], '/animer/ABCD/simulateur')).toEqual({ focus: ABCD, others: [PFYQ] })
  })
  it('ailleurs, ou soirée de la page déjà terminée : la plus récente', () => {
    expect(focusGame([PFYQ, ABCD], '/atelier')).toEqual({ focus: PFYQ, others: [ABCD] })
    expect(focusGame([PFYQ], '/animer/ZZZZ')).toEqual({ focus: PFYQ, others: [] })
  })
  it('aucune soirée ouverte', () => {
    expect(focusGame([], '/atelier')).toEqual({ focus: null, others: [] })
  })
  it('libellés de phase', () => {
    expect(PHASE_LABEL).toEqual({ lobby: 'Salon', playing: 'En cours' })
  })
})

describe('menu organisateur : entrée active', () => {
  it.each([
    ['/animer', 'soiree'], ['/animer/ABCD', 'soiree'], ['/ecran', 'nouvelle'], ['/atelier/quiz/x', 'atelier'],
    ['/atelier', 'atelier'], ['/atelier/mot-de-passe', 'compte'], ['/', null], ['/ecran/ABCD', null],
  ] as const)('%s → %s', (path, entry) => {
    expect(activeEntry(path)).toBe(entry)
  })
})

describe('invitation', () => {
  it('lien joueur et lien de l’écran', () => {
    const m = inviteMessage('https://x.app', 'PFYQ')
    expect(m.url).toBe('https://x.app/jouer/PFYQ')
    expect(m.text).toContain('https://x.app/ecran/PFYQ')
    expect(m.text).toContain('PFYQ')
    expect(m.title).toBe('Le Dard d’Or')
  })
  it('code à échapper', () => {
    expect(inviteMessage('https://x.app', 'A B').url).toBe('https://x.app/jouer/A%20B')
  })
})

describe('routeCode', () => {
  it('code de la télécommande, en majuscules', () => {
    expect(routeCode('/animer/ABCD')).toBe('ABCD')
    expect(routeCode('/animer/abcd')).toBe('ABCD')
    expect(routeCode('/animer/ABCD/x')).toBe('ABCD')
  })
  it('hors télécommande : null', () => {
    expect(routeCode('/animer')).toBeNull()
    expect(routeCode('/atelier')).toBeNull()
  })
  it('adresse mal encodée : null, sans lever', () => expect(routeCode('/animer/%E0%A4%A')).toBeNull())
  it('focusGame retrouve la soirée d’une adresse en minuscules', () => {
    expect(focusGame([{ code: 'XYZW', phase: 'lobby' }, { code: 'ABCD', phase: 'playing' }], '/animer/abcd').focus?.code).toBe('ABCD')
  })
})
