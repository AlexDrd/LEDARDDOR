import { describe, expect, it } from 'vitest'
import { canJudge, duelStatus, turnLog } from '@/engine/duel'
import { initialState, reduceHost } from '@/engine/reducer'
import type { ItemMeta } from '@/engine/types'

const T2 = ['a', 'b']
const T3 = ['a', 'b', 'c']
const ok = { ok: true }
const ko = { ok: false }
const st = (teams: string[], idx: number, lives: number, kind: 'list' | 'faces' | 'race', n: number, h: { ok: boolean; face?: number }[]) =>
  duelStatus(teams, idx, lives, kind, n, h)

describe('duelStatus', () => {
  it('historique vide : toutes les vies, première équipe', () => {
    const s = st(T2, 0, 3, 'list', 5, [])
    expect(s.lives).toEqual({ a: 3, b: 3 })
    expect(s.alive).toEqual(['a', 'b'])
    expect(s.turnTeamId).toBe('a')
    expect(s.nextItem).toBe(0)
    expect(s.winnerTeamId).toBeNull()
    expect(s.exhausted).toBe(false)
  })
  it('2 équipes : alternance et départ décalé par itemIndex', () => {
    expect(st(T2, 1, 3, 'list', 5, []).turnTeamId).toBe('b')
    expect(st(T2, 2, 3, 'list', 5, []).turnTeamId).toBe('a')
    expect(st(T2, 0, 3, 'list', 5, [ok]).turnTeamId).toBe('b')
    expect(st(T2, 0, 3, 'list', 5, [ok, ok]).turnTeamId).toBe('a')
  })
  it('un ❌ retire une vie, puis élimination et gagnant', () => {
    expect(st(T2, 0, 2, 'list', 9, [ko]).lives).toEqual({ a: 1, b: 2 })
    const s = st(T2, 0, 1, 'list', 9, [ko])
    expect(s.alive).toEqual(['b'])
    expect(s.winnerTeamId).toBe('b')
    expect(s.turnTeamId).toBeNull()
    expect(s.nextItem).toBeNull()
  })
  it('3 équipes : une équipe éliminée est sautée', () => {
    // a rate (éliminée), b ok, c ok -> b doit rejouer, pas a
    const s = st(T3, 0, 1, 'list', 9, [ko, ok, ok])
    expect(s.alive).toEqual(['b', 'c'])
    expect(s.turnTeamId).toBe('b')
    expect(s.winnerTeamId).toBeNull()
    const w = st(T3, 0, 1, 'list', 9, [ko, ko])
    expect(w.winnerTeamId).toBe('c')
  })
  it('liste : nextItem avance, exhausted à la fin', () => {
    expect(st(T2, 0, 3, 'list', 2, [ok]).nextItem).toBe(1)
    const s = st(T2, 0, 3, 'list', 2, [ok, ok])
    expect(s.exhausted).toBe(true)
    expect(s.nextItem).toBeNull()
  })
  it('visages : cited se remplit, pas de nextItem', () => {
    const s = st(T2, 0, 3, 'faces', 6, [{ ok: true, face: 4 }, ko, { ok: true, face: 1 }])
    expect(s.cited).toEqual([4, 1])
    expect(s.nextItem).toBeNull()
    expect(s.exhausted).toBe(false)
  })
  it('les jugements après un gagnant sont ignorés', () => {
    const s = st(T2, 0, 1, 'list', 9, [ko, ko, ko])
    expect(s.lives).toEqual({ a: 0, b: 1 })
  })
  it('un seule équipe : pas de gagnant', () => {
    expect(st(['a'], 0, 1, 'list', 5, [ko]).winnerTeamId).toBeNull()
  })
})

describe('canJudge', () => {
  it('refuse après un gagnant', () => {
    const s = st(T2, 0, 1, 'list', 9, [ko])
    expect(canJudge(s, 'list', ok, 9)).toBe(false)
  })
  it('refuse quand les items sont épuisés (liste)', () => {
    expect(canJudge(st(T2, 0, 3, 'list', 1, [ok]), 'list', ok, 1)).toBe(false)
  })
  it('liste : refuse un face', () => {
    expect(canJudge(st(T2, 0, 3, 'list', 5, []), 'list', { ok: true, face: 1 }, 5)).toBe(false)
    expect(canJudge(st(T2, 0, 3, 'list', 5, []), 'list', ko, 5)).toBe(true)
  })
  it('visages : déjà cité, hors bornes, sans index', () => {
    const s = st(T2, 0, 3, 'faces', 6, [{ ok: true, face: 2 }])
    expect(canJudge(s, 'faces', { ok: true, face: 2 }, 6)).toBe(false)
    expect(canJudge(s, 'faces', { ok: true, face: 6 }, 6)).toBe(false)
    expect(canJudge(s, 'faces', { ok: true, face: -1 }, 6)).toBe(false)
    expect(canJudge(s, 'faces', { ok: true }, 6)).toBe(false)
    expect(canJudge(s, 'faces', { ok: true, face: 3 }, 6)).toBe(true)
    expect(canJudge(s, 'faces', ko, 6)).toBe(true)
    expect(canJudge(s, 'faces', { ok: false, face: 3 }, 6)).toBe(false)
  })
})

describe('annuler = retirer le dernier jugement', () => {
  it('restaure exactement l’état', () => {
    const h = [{ ok: true, face: 0 }, ko, { ok: true, face: 3 }]
    for (let k = 0; k < h.length; k++) {
      const before = st(T3, 1, 2, 'faces', 6, h.slice(0, k))
      expect(st(T3, 1, 2, 'faces', 6, h.slice(0, k + 1).slice(0, k))).toEqual(before)
    }
  })
})

describe('reducer', () => {
  const items: ItemMeta[] = [
    { id: 'd', kind: 'question', steps: 3, duel: { playStep: 1, resultStep: 2 } },
    { id: 'x', kind: 'title', steps: 1 },
  ]
  const play = (s = initialState(), now = 1000) => reduceHost(s, { type: 'start' }, items, new Set(), now)
  it('aucune manche avant playStep, ouverte à playStep', () => {
    const s0 = play()
    expect(s0.round).toBeNull()
    const s1 = reduceHost(s0, { type: 'next' }, items, new Set(), 2000)
    expect(s1.round).toEqual({ key: 'd', status: 'open' })
  })
  it('à resultStep : fermée et scored ; prev ne la rouvre pas', () => {
    let s = play()
    s = reduceHost(s, { type: 'next' }, items, new Set())
    s = reduceHost(s, { type: 'next' }, items, new Set())
    expect(s.round?.status).toBe('closed')
    expect(s.scored).toEqual(['d'])
    s = reduceHost(s, { type: 'prev' }, items, new Set())
    expect(s.step).toBe(1)
    expect(s.round?.status).toBe('closed')
    expect(s.scored).toEqual(['d'])
  })
  it('stepStartedAt posé à chaque déplacement', () => {
    const s0 = play(initialState(), 1000)
    expect(s0.stepStartedAt).toBe(1000)
    expect(reduceHost(s0, { type: 'next' }, items, new Set(), 2500).stepStartedAt).toBe(2500)
    expect(reduceHost(s0, { type: 'toggleScores' }, items, new Set(), 9).stepStartedAt).toBe(1000)
  })
})

describe('duelStatus — course (calcul mental) : la première équipe à N bonnes réponses gagne', () => {
  // `lives` = nombre de bonnes réponses pour gagner (7 calculs, 4 pour gagner : un BO7).
  const race = (teams: string[], target: number, n: number, h: { ok: boolean; teamId?: string }[]) => duelStatus(teams, 0, target, 'race', n, h)
  const found = (teamId: string) => ({ ok: true, teamId })
  const nobody = { ok: false }

  it('pas de tour : le calcul en cours est le premier non joué', () => {
    const s = race(T2, 4, 7, [])
    expect(s.turnTeamId).toBeNull()
    expect(s.nextItem).toBe(0)
    expect(s.found).toEqual({ a: 0, b: 0 })
  })
  it('chaque bonne réponse compte un point pour l’équipe qui trouve ; personne n’est éliminé', () => {
    const s = race(T2, 4, 7, [found('a'), found('b'), found('a')])
    expect(s.found).toEqual({ a: 2, b: 1 })
    expect(s.alive).toEqual(['a', 'b'])
    expect(s.winnerTeamId).toBeNull()
    expect(s.nextItem).toBe(3)
  })
  it('personne n’a trouvé : aucun point, calcul suivant', () => {
    const s = race(T2, 4, 7, [nobody])
    expect(s.found).toEqual({ a: 0, b: 0 })
    expect(s.nextItem).toBe(1)
  })
  it('BO7 : la première à 4 bonnes réponses gagne, même si l’autre en a 3', () => {
    const h = [found('a'), found('b'), found('b'), found('a'), found('b'), found('a')]
    expect(race(T2, 4, 7, h).winnerTeamId).toBeNull()
    const s = race(T2, 4, 7, [...h, found('a')])
    expect(s.winnerTeamId).toBe('a')
    expect(s.found).toEqual({ a: 4, b: 3 })
    expect(s.nextItem).toBeNull()
  })
  it('à 3 équipes : toujours la première à N, les autres ne perdent rien', () => {
    const s = race(T3, 2, 9, [found('a'), found('b'), found('c'), found('b')])
    expect(s.winnerTeamId).toBe('b')
    expect(s.found).toEqual({ a: 1, b: 2, c: 1 })
  })
  it('calculs épuisés sans gagnant : l’équipe en tête gagne', () => {
    const s = race(T2, 4, 7, [found('a'), nobody, found('b'), found('a'), nobody, found('a'), nobody])
    expect(s.exhausted).toBe(true)
    expect(s.winnerTeamId).toBe('a')
  })
  it('calculs épuisés à égalité : pas de gagnant (calcul décisif à ajouter)', () => {
    const s = race(T2, 4, 4, [found('a'), found('b'), nobody, nobody])
    expect(s.exhausted).toBe(true)
    expect(s.winnerTeamId).toBeNull()
    expect(s.nextItem).toBeNull()
  })
  it('canJudge : une équipe pour « trouvé », aucune pour « personne »', () => {
    const s = race(T3, 1, 9, [])
    expect(canJudge(s, 'race', found('a'), 9)).toBe(true)
    expect(canJudge(s, 'race', { ok: true }, 9)).toBe(false)
    expect(canJudge(s, 'race', found('zzz'), 9)).toBe(false)
    expect(canJudge(s, 'race', nobody, 9)).toBe(true)
    expect(canJudge(s, 'race', { ok: false, teamId: 'a' }, 9)).toBe(false)
    expect(canJudge(s, 'race', { ok: true, teamId: 'a', face: 1 }, 9)).toBe(false)
  })
})

describe('turnLog', () => {
  it('équipe qui jouait à chaque jugement (l’éliminée ne rejoue plus)', () => {
    const h = [{ ok: true }, { ok: false }, { ok: true }, { ok: true }]
    expect(turnLog(['a', 'b', 'c'], 0, 1, 'list', 10, h)).toEqual([
      { teamId: 'a', ok: true }, { teamId: 'b', ok: false }, { teamId: 'c', ok: true }, { teamId: 'a', ok: true },
    ])
  })
})
