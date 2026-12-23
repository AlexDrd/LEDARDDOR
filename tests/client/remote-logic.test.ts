import { describe, expect, it } from 'vitest'
import type { HostAttempt, HostSnapshot } from '@/engine/snapshot'
import { canAccept, controlsFor, formatVote, headerLabel, latestPerTeam, newestFirst, nextHint, voteProgress } from '@/app/animer/[code]/remote-logic'

function snap(over: Partial<HostSnapshot> = {}): HostSnapshot {
  return {
    code: 'ABCD', version: 1, serverNow: 0, phase: 'playing', overlay: null, wheel: null, wheelSpins: {}, nextCode: null, teams: [], unassigned: [],
    current: { itemId: 'i', kind: 'question', label: null, step: 0, stepStartedAt: null, steps: 3, view: { format: 'swap-face', step: 0, data: {} }, round: { status: 'open', winner: null } },
    quizTitle: null, hostChannel: 'h', host: null, position: 3, total: 12, attempts: [], roundKey: null, nextLabel: null, nextTimer: null, outline: [], furthest: 2, duel: null, players: [],
    ...over,
  }
}
const att = (id: string, createdAt: string, accepted = false): HostAttempt => ({
  id, gameId: 'g', roundKey: 'r', playerId: 'p', teamId: 't', text: id, accepted, createdAt, nickname: 'Zoé',
})

describe('headerLabel', () => {
  it('question : position, format, étape', () => {
    expect(headerLabel(snap())).toBe('3/12 · Swap Face · étape 1/3')
  })
  it('élément sans question : libellé, sans étape', () => {
    const s = snap({ current: { itemId: 'i', kind: 'title', label: 'Manche 2', step: 0, stepStartedAt: null, steps: 1, view: null, round: null } })
    expect(headerLabel(s)).toBe('3/12 · Manche 2')
    const sc = snap({ current: { itemId: 'i', kind: 'scores', label: null, step: 0, stepStartedAt: null, steps: 1, view: null, round: null } })
    expect(headerLabel(sc)).toBe('3/12 · Scores')
  })
  it('lobby et fin', () => {
    expect(headerLabel(snap({ phase: 'lobby', current: null }))).toBe('Salon d\u2019attente')
    expect(headerLabel(snap({ phase: 'ended', current: null }))).toBe('Partie terminée')
  })
})

describe('newestFirst', () => {
  it('trie du plus récent au plus ancien sans muter', () => {
    const input = [att('a', '2026-01-01T10:00:00Z'), att('c', '2026-01-01T10:00:02Z'), att('b', '2026-01-01T10:00:01Z')]
    expect(newestFirst(input).map((a) => a.id)).toEqual(['c', 'b', 'a'])
    expect(input.map((a) => a.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('controlsFor', () => {
  it('lobby : seulement Lancer', () => {
    expect(controlsFor(snap({ phase: 'lobby', current: null }))).toEqual({
      canStart: true, canPrev: false, canNext: false, canToggleScores: false, canEnd: false, canAdjust: false,
    })
  })
  it('en jeu : navigation active, pas de Lancer', () => {
    const c = controlsFor(snap())
    expect(c).toMatchObject({ canStart: false, canPrev: true, canNext: true, canToggleScores: true, canEnd: true, canAdjust: true })
  })
  it('terminée : rien sauf les corrections de score', () => {
    expect(controlsFor(snap({ phase: 'ended', current: null }))).toEqual({
      canStart: false, canPrev: false, canNext: false, canToggleScores: false, canEnd: false, canAdjust: true,
    })
  })
})

describe('canAccept turn', () => {
  it('jamais pour une manche tour par tour', () => {
    const s = snap()
    s.current!.round!.turn = { teamId: 't', deadline: null, history: [] }
    expect(canAccept(att('a', 'x'), s)).toBe(false)
  })
})

describe('canAccept', () => {
  it('refusée + manche ouverte seulement', () => {
    expect(canAccept(att('a', 'x'), snap())).toBe(true)
    expect(canAccept(att('a', 'x', true), snap())).toBe(false)
    const closed = snap({ current: { ...snap().current!, round: { status: 'closed', winner: null } } })
    expect(canAccept(att('a', 'x'), closed)).toBe(false)
  })
  it('jamais pendant un duel (les points viennent des jugements)', () => {
    const duel = { teams: [], turnTeamId: null, last: null, cited: [], winnerTeamId: null, exhausted: false, n: 0 }
    expect(canAccept(att('a', 'x'), snap({ current: { ...snap().current!, round: { status: 'open', winner: null, duel } } }))).toBe(false)
  })
  it('jamais pendant une manche équipe (votes)', () => {
    const team = snap({ current: { ...snap().current!, round: { status: 'open', winner: null, team: { deadline: 1, answered: [], results: null } } } })
    expect(canAccept(att('a', 'x'), team)).toBe(false)
  })
})

describe('voteProgress', () => {
  const teams = ['t1', 't2', 't3'].map((id) => ({ id, name: id, color: '#000', score: 0, players: 1, nicknames: [] }))
  const team = (answered: string[], results: null | [] = null) => ({ deadline: 1, answered, results })
  const withTeam = (t: ReturnType<typeof team> | undefined) =>
    snap({ teams, current: { itemId: 'i', kind: 'question', label: null, step: 1, stepStartedAt: null, steps: 3, view: null, round: { status: 'open', winner: null, team: t } } })
  it('vote d’équipe en cours : x/n équipes ont voté', () => {
    expect(voteProgress(withTeam(team([])))).toBe('0/3 équipes ont voté')
    expect(voteProgress(withTeam(team(['t1', 't3'])))).toBe('2/3 équipes ont voté')
  })
  it('ignore les équipes inconnues', () => {
    expect(voteProgress(withTeam(team(['t1', 'zz'])))).toBe('1/3 équipes ont voté')
  })
  it('rien hors vote ou après la révélation', () => {
    expect(voteProgress(snap())).toBeNull()
    expect(voteProgress(withTeam(undefined))).toBeNull()
    expect(voteProgress(withTeam(team(['t1'], [])))).toBeNull()
  })
})

describe('latestPerTeam', () => {
  const at = (id: string, teamId: string, createdAt: string) => ({ ...att(id, createdAt), teamId })
  it('garde la tentative la plus récente de chaque équipe, plus récentes en premier', () => {
    const input = [
      at('a1', 'A', '2026-01-01T10:00:00Z'), at('b1', 'B', '2026-01-01T10:00:01Z'),
      at('a2', 'A', '2026-01-01T10:00:03Z'), at('b2', 'B', '2026-01-01T10:00:02Z'), at('a3', 'A', '2026-01-01T10:00:04Z'),
    ]
    expect(latestPerTeam(input).map((a) => a.id)).toEqual(['a3', 'b2'])
    expect(input).toHaveLength(5)
  })
  it('liste vide', () => expect(latestPerTeam([])).toEqual([]))
})

describe('formatVote', () => {
  const items = [{ id: 'aaa111', name: 'Ortolan', image: 'o.jpg' }, { id: 'bbb222', name: 'Mésange', image: 'm.jpg' }, { id: 'ccc333', name: 'Pinson', image: 'p.jpg' }]
  const view = { format: 'classement' as const, step: 1, data: { prompt: 'p', unit: '', items } }
  it('Classement : noms dans l’ordre envoyé, joints par ›', () => {
    expect(formatVote(view, 'ccc333,aaa111,bbb222')).toBe('Pinson › Ortolan › Mésange')
  })
  it('Classement : id inconnu → texte brut', () => {
    expect(formatVote(view, 'ccc333,zzz999,bbb222')).toBe('ccc333,zzz999,bbb222')
  })
  it('Classement sans éléments → texte brut', () => {
    expect(formatVote({ ...view, data: {} }, 'ccc333,aaa111')).toBe('ccc333,aaa111')
  })
  it('autres formats ou vue absente : texte tel quel', () => {
    expect(formatVote({ format: 'comparaison', step: 1, data: { items } }, 'aaa111')).toBe('aaa111')
    expect(formatVote(undefined, 'A')).toBe('A')
  })
})

describe('nextHint', () => {
  const at = (step: number, steps: number, kind: 'question' | 'title' = 'question') =>
    ({ itemId: 'i', kind, label: null, step, stepStartedAt: null, steps, view: null, round: null })
  it('étape suivante dans la même question', () => {
    expect(nextHint(snap({ current: at(0, 3), nextLabel: 'Drapeaux' }))).toEqual({ text: 'Étape 2/3', endsGame: false })
  })
  it('dernière étape : annonce l’élément suivant', () => {
    expect(nextHint(snap({ current: at(2, 3), nextLabel: 'Drapeaux : Zambie' }))).toEqual({ text: 'Drapeaux : Zambie', endsGame: false })
    expect(nextHint(snap({ current: at(0, 1, 'title'), nextLabel: 'Scores' }))).toEqual({ text: 'Scores', endsGame: false })
  })
  it('dernier élément, dernière étape : termine la partie', () => {
    expect(nextHint(snap({ current: at(2, 3), position: 12, total: 12, nextLabel: null }))).toEqual({ text: 'Fin de la partie', endsGame: true })
  })
  it('annonce le chrono que Suivant va lancer', () => {
    expect(nextHint(snap({ current: at(0, 10), nextTimer: 60 }))).toEqual({ text: '⏱ Lance le chrono · 60 s', endsGame: false, timer: true })
  })
  it('hors jeu : rien', () => {
    expect(nextHint(snap({ phase: 'lobby', current: null }))).toBeNull()
  })
})

describe('controlsFor : précédent', () => {
  it('bloqué au tout début (élément 1, étape 1)', () => {
    const first = { itemId: 'i', kind: 'title' as const, label: null, step: 0, stepStartedAt: null, steps: 1, view: null, round: null }
    expect(controlsFor(snap({ current: first, position: 1 })).canPrev).toBe(false)
    expect(controlsFor(snap({ current: { ...first, step: 0 }, position: 2 })).canPrev).toBe(true)
  })
})
