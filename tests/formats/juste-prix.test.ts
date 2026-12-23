import { describe, expect, it } from 'vitest'
import { justePrix, type JustePrixContent } from '@/formats/juste-prix/definition'
import { resolveSteps } from '@/formats/registry'

const item = (i: number, price = 100 * (i + 1)) => ({ id: `item0${i}`, name: `Objet ${i}`, image: `img${i}.jpg`, price })
const content = (n = 3): JustePrixContent => ({
  items: Array.from({ length: n }, (_, i) => item(i)),
  seconds: 60, source: 'https://exemple.fr/x', note: 'NOTE-SECRETE',
})
const ok = (c: unknown) => justePrix.schema.safeParse(c).success

describe('schéma', () => {
  it('accepte 1 objet valide', () => expect(ok({ items: [item(0)], seconds: 60 })).toBe(true))
  it('refuse 0 ou 7 objets', () => {
    expect(ok({ ...content(), items: [] })).toBe(false)
    expect(ok(content(7))).toBe(false)
  })
  it('refuse les id en double', () => {
    const c = content(2)
    c.items[1].id = c.items[0].id
    expect(ok(c)).toBe(false)
  })
  it('refuse un prix négatif, décimal ou trop grand', () => {
    for (const price of [-1, 1.5, 10_000_001]) {
      const c = content(1)
      c.items[0].price = price
      expect(ok(c)).toBe(false)
    }
  })
  it('refuse seconds 9 et 181, accepte 10 et 180', () => {
    expect(ok({ ...content(), seconds: 9 })).toBe(false)
    expect(ok({ ...content(), seconds: 181 })).toBe(false)
    expect(ok({ ...content(), seconds: 10 })).toBe(true)
    expect(ok({ ...content(), seconds: 180 })).toBe(true)
  })
  it('refuse une source ftp', () => expect(ok({ ...content(), source: 'ftp://x.fr/a' })).toBe(false))
})

describe('description', () => {
  it('une description vide après trim est retirée', () => {
    const r = justePrix.schema.parse({ items: [{ ...item(0), description: '   ' }], seconds: 60 })
    expect(r.items[0].description).toBeUndefined()
  })
})

describe('parse', () => {
  const parse = justePrix.turns!.parse
  it('lit les entiers avec espaces', () => {
    expect(parse('1 234')).toBe(1234)
    expect(parse('1\u00a0234')).toBe(1234)
  })
  it('refuse le reste', () => {
    for (const t of ['12,5', '-3', 'abc', '', '1000000000']) expect(parse(t)).toBeNull()
  })
})

describe('judge', () => {
  it('trois verdicts', () => {
    const c = content(3) // total 600
    expect(justePrix.turns!.judge(c, 599)).toBe('plus')
    expect(justePrix.turns!.judge(c, 601)).toBe('moins')
    expect(justePrix.turns!.judge(c, 600)).toBe('exact')
  })
})

describe('bonus de la plus proche', () => {
  const bonus = (guesses: { teamId: string; value: number }[]) => justePrix.turns!.bonus!(content(), guesses) // total 600
  it('personne n’a trouvé : seule l’équipe la plus proche, 1 point à moins de 5 %, 2 à moins de 1 %', () => {
    expect(bonus([{ teamId: 'a', value: 500 }, { teamId: 'b', value: 580 }])).toEqual({ teamId: 'b', points: 1 })
    expect(bonus([{ teamId: 'a', value: 597 }, { teamId: 'b', value: 580 }])).toEqual({ teamId: 'a', points: 2 })
    expect(bonus([{ teamId: 'a', value: 500 }, { teamId: 'b', value: 700 }])).toBeNull()
  })
  it('égalité : la première proposition', () => {
    expect(bonus([{ teamId: 'a', value: 590 }, { teamId: 'b', value: 610 }])).toEqual({ teamId: 'a', points: 1 })
  })
  it('prix exact trouvé ou aucune proposition : pas de bonus', () => {
    expect(bonus([{ teamId: 'a', value: 597 }, { teamId: 'b', value: 600 }])).toBeNull()
    expect(bonus([])).toBeNull()
  })
})

describe('publicView', () => {
  const c = content(3)
  it('étapes 0 et 1 : aucun prix', () => {
    for (const step of [0, 1]) {
      const v = justePrix.publicView(c, step)
      expect(v).not.toHaveProperty('prices')
      expect(v).not.toHaveProperty('total')
      for (const i of v.items as object[]) expect(Object.keys(i).sort()).toEqual(['id', 'image', 'name'])
    }
  })
  it('description présente si renseignée', () => {
    const d = { ...c, items: [{ ...c.items[0], description: 'desc' }] }
    expect(Object.keys((justePrix.publicView(d, 0).items as object[])[0]).sort()).toEqual(['description', 'id', 'image', 'name'])
  })
  it('étape 2 : le total seul ; étape 3 : le ticket, prix cachés ; étape 4 : tous les prix d’un coup', () => {
    expect(justePrix.publicView(c, 2)).toMatchObject({ prices: [], total: 600 })
    expect(justePrix.publicView(c, 2)).not.toHaveProperty('ticket')
    expect(justePrix.publicView(c, 2)).not.toHaveProperty('final')
    expect(justePrix.publicView(c, 3)).toMatchObject({ prices: [], total: 600, ticket: true })
    expect(justePrix.publicView(c, 3)).not.toHaveProperty('final')
    expect(justePrix.publicView(c, 4)).toMatchObject({ prices: [100, 200, 300], total: 600, ticket: true, final: true })
  })
  it('jamais la note ni la source', () => {
    for (let s = 0; s < 6; s++) {
      const json = JSON.stringify(justePrix.publicView(c, s))
      expect(json).not.toContain('NOTE-SECRETE')
      expect(json).not.toContain('exemple.fr')
    }
  })
})

describe('pas et vues', () => {
  it('steps = 5 quel que soit le nombre d’objets, turns', () => {
    expect(resolveSteps(justePrix as never, content(4))).toBe(5)
    expect(resolveSteps(justePrix as never, content(1))).toBe(5)
    expect(justePrix.turns).toMatchObject({ openStep: 1, revealStep: 2 })
  })
  it('hostView et summary', () => {
    const h = justePrix.hostView(content(2))
    expect(h.answer.split('\n')).toEqual(['Objet 0 — 100 €', 'Objet 1 — 200 €', 'Total : 300 €'])
    expect(h.notes).toBe('NOTE-SECRETE\nhttps://exemple.fr/x')
    expect(justePrix.summary(content(2))).toBe('Objet 0, Objet 1 (2 objets)')
  })
})
