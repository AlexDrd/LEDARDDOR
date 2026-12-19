import { describe, expect, it } from 'vitest'
import { classement, correctOrder, countWellPlaced, isRightAt, parseOrder, picksAt, type ClassementContent } from '@/formats/classement/definition'
import { getFormat } from '@/formats/registry'

const mk = (id: string, value: number, extra: object = {}) => ({ id, name: `N-${id}`, image: `${id}.jpg`, value, source: 'https://example.org/s', ...extra })
const c: ClassementContent = {
  prompt: 'Du plus ancien au plus récent', direction: 'asc', unit: 'ap. J.-C.', seconds: 60,
  items: [mk('ccc333', 30), mk('aaa111', 10, { anecdote: 'ancien' }), mk('ddd444', 40), mk('bbb222', 20)],
  note: 'secret-note',
}
const team = classement.team!

describe('format Classement', () => {
  it('schéma : accepte 4 éléments valides', () => expect(classement.schema.safeParse(c).success).toBe(true))
  it('schéma : refuse les contenus invalides', () => {
    const bad = (o: object) => classement.schema.safeParse({ ...c, ...o }).success
    expect(bad({ items: c.items.slice(0, 3) })).toBe(false)
    expect(bad({ items: Array.from({ length: 11 }, (_, i) => mk(`id${String(i).padStart(4, '0')}`, i)) })).toBe(false)
    expect(bad({ items: [...c.items.slice(0, 3), mk('aaa111', 99)] })).toBe(false)
    expect(bad({ seconds: 9 })).toBe(false)
    expect(bad({ seconds: 181 })).toBe(false)
    expect(bad({ items: [...c.items.slice(0, 3), mk('eee555', 1, { source: '' })] })).toBe(false)
    expect(bad({ items: [...c.items.slice(0, 3), mk('eee555', 1, { source: 'ftp://x' })] })).toBe(false)
    expect(bad({ items: [...c.items.slice(0, 3), mk('eee555', NaN)] })).toBe(false)
  })
  it('correctOrder asc, desc et stabilité', () => {
    expect(correctOrder(c).map((i) => i.id)).toEqual(['aaa111', 'bbb222', 'ccc333', 'ddd444'])
    expect(correctOrder({ ...c, direction: 'desc' }).map((i) => i.id)).toEqual(['ddd444', 'ccc333', 'bbb222', 'aaa111'])
    const ties = { ...c, items: [mk('zzz999', 5), mk('yyy888', 5), mk('xxx777', 1), mk('www666', 9)] }
    expect(correctOrder(ties).map((i) => i.id)).toEqual(['xxx777', 'zzz999', 'yyy888', 'www666'])
    expect(correctOrder({ ...ties, direction: 'desc' }).map((i) => i.id)).toEqual(['www666', 'zzz999', 'yyy888', 'xxx777'])
  })
  it('parseOrder', () => expect(parseOrder(' a , b,c ')).toEqual(['a', 'b', 'c']))
  it('isValid', () => {
    expect(team.isValid(c, 0, 'ddd444,aaa111,ccc333,bbb222')).toBe(true)
    expect(team.isValid(c, 0, 'aaa111,bbb222,ccc333')).toBe(false)
    expect(team.isValid(c, 0, 'aaa111,aaa111,ccc333,ddd444')).toBe(false)
    expect(team.isValid(c, 0, 'aaa111,bbb222,ccc333,zzzzzz')).toBe(false)
    expect(team.isValid(c, 0, '')).toBe(false)
  })
  it('score', () => {
    expect(team.score(c, 0, 'aaa111,bbb222,ccc333,ddd444')).toBe(4)
    expect(team.score(c, 0, 'ddd444,ccc333,bbb222,aaa111')).toBe(0)
    const ties = { ...c, items: [mk('zzz999', 5), mk('yyy888', 5), mk('xxx777', 1), mk('www666', 9)] }
    expect(team.score(ties, 0, 'xxx777,yyy888,zzz999,www666')).toBe(4)
    expect(team.score(ties, 0, 'xxx777,zzz999,yyy888,www666')).toBe(4)
  })
  it('isRightAt : seulement les rangs dévoilés, une valeur égale compte', () => {
    const revealed = [{ id: 'a' }, { id: 'b', same: ['c'] }, { id: 'c', same: ['b'] }]
    expect([0, 1, 2, 3].map((r) => isRightAt(['a', 'c', 'd', 'b'], r, revealed))).toEqual([true, true, false, false])
    expect(isRightAt(['a', 'b'], 1, revealed.slice(0, 1))).toBe(false)
    // L'ex æquo n'est pas encore dévoilé : déjà bon.
    expect(isRightAt(['a', 'c'], 1, revealed.slice(0, 2))).toBe(true)
  })
  it('picksAt : la réponse de chaque équipe à un rang dévoilé, dans l’ordre des équipes', () => {
    const answers = [{ teamId: 't1', answer: 'a,b,c' }, { teamId: 't2', answer: 'b,a,c' }, { teamId: 't3', answer: 'b,c,a' }, { teamId: 't4', answer: null }]
    expect(picksAt(['t2', 't1', 't4', 't9'], answers, 0, [{ id: 'a' }])).toEqual([
      { teamId: 't2', id: 'b', right: false },
      { teamId: 't1', id: 'a', right: true },
      { teamId: 't4', id: null, right: false },
    ])
    expect(picksAt(['t1'], answers, 1, [{ id: 'a' }])).toEqual([])
  })
  it('éléments de même valeur : signalés dans la révélation', () => {
    const ties = { ...c, items: [mk('zzz999', 5), mk('yyy888', 5), mk('xxx777', 1), mk('www666', 9)] }
    const shown = classement.publicView(ties, 3).revealed as { id: string; same?: string[] }[]
    expect(shown.map((x) => [x.id, x.same])).toEqual([['xxx777', undefined], ['zzz999', ['yyy888']]])
  })
  it('countWellPlaced', () => {
    const ranked = [{ id: 'a', value: 1 }, { id: 'b', value: 2 }]
    expect(countWellPlaced(['a', 'b'], ranked)).toBe(2)
    expect(countWellPlaced(['b', 'a'], ranked)).toBe(0)
    expect(countWellPlaced(['a', 'x'], ranked)).toBe(1)
  })
  it('countWellPlaced : ordre de longueur différente ou avec doublon → 0', () => {
    const ties = [{ id: 'a', value: 5 }, { id: 'b', value: 5 }, { id: 'c', value: 9 }]
    expect(countWellPlaced(['a', 'a', 'c'], ties)).toBe(0)
    expect(countWellPlaced(['a', 'b'], ties)).toBe(0)
    expect(countWellPlaced(['a', 'b', 'c', 'd'], ties)).toBe(0)
    expect(countWellPlaced(['b', 'a', 'c'], ties)).toBe(3)
  })
  it('publicView : liste blanche par étape', () => {
    for (const s of [0, 1]) {
      const v = classement.publicView(c, s) as { items: Record<string, unknown>[] }
      expect(Object.keys(v)).not.toContain('revealed')
      expect(v.items.map((i) => i.id)).toEqual(['aaa111', 'bbb222', 'ccc333', 'ddd444'])
      for (const it of v.items) expect(Object.keys(it).sort()).toEqual(['id', 'image', 'name'])
    }
    const v2 = classement.publicView(c, 2) as { revealed: { id: string; value: number; anecdote?: string }[]; final?: boolean }
    expect(v2.revealed).toHaveLength(1)
    expect(v2.revealed[0]).toMatchObject({ id: 'aaa111', value: 10, anecdote: 'ancien' })
    expect(v2.final).toBeUndefined()
    const vf = classement.publicView(c, 6) as { revealed: unknown[]; final?: boolean }
    expect(vf.final).toBe(true)
    expect(vf.revealed).toHaveLength(4)
    for (let s = 0; s <= 6; s++) {
      const json = JSON.stringify(classement.publicView(c, s))
      expect(json).not.toContain('example.org')
      expect(json).not.toContain('secret-note')
      expect(json).not.toContain('source')
    }
  })
  it('pas et manches', () => {
    expect(getFormat('classement')).toBeTruthy()
    expect((classement.steps as (c: ClassementContent) => number)(c)).toBe(7)
    expect(team.rounds(c)).toEqual([{ openStep: 1, revealStep: 2 }])
    expect(team.seconds(c)).toBe(60)
  })
  it('hostView et summary', () => {
    const h = classement.hostView(c)
    expect(h.answer.split('\n')[0]).toBe('1. N-aaa111 — 10 ap. J.-C. · ancien')
    expect(h.answer.split('\n')).toHaveLength(4)
    expect(h.notes).toBe('secret-note')
    expect(classement.summary(c)).toBe('Du plus ancien au plus récent (4 éléments)')
  })
  it('hostView : anecdote de chaque rang quand elle existe', () => {
    const lines = classement.hostView(c).answer.split('\n')
    expect(lines[0]).toBe('1. N-aaa111 — 10 ap. J.-C. · ancien')
    expect(lines[1]).toBe('2. N-bbb222 — 20 ap. J.-C.')
    const blank = { ...c, items: c.items.map((i) => ({ ...i, anecdote: '  ' })) }
    expect(classement.hostView(blank).answer.split('\n')[0]).toBe('1. N-aaa111 — 10 ap. J.-C.')
  })
  it('hostView : année sans séparateur de milliers', () => {
    const years: ClassementContent = {
      ...c, unit: '',
      items: [mk('aaa111', 1950, { name: 'Ortolan', anecdote: 'Interdit en 1999' }), mk('bbb222', 1789), mk('ccc333', 2024), mk('ddd444', 12000)],
    }
    const lines = classement.hostView(years).answer.split('\n')
    expect(lines[0]).toBe('1. N-bbb222 — 1789')
    expect(lines[1]).toBe('2. Ortolan — 1950 · Interdit en 1999')
    expect(lines[3]).toMatch(/^4\. N-ddd444 — 12[  ]000$/)
  })
  it('schéma : unité trimée', () => {
    const r = classement.schema.safeParse({ ...c, unit: '  kg  ' })
    expect(r.success && r.data.unit).toBe('kg')
  })
})
