import { describe, expect, it } from 'vitest'
import {
  labelOf,
  mergeResults,
  namesFor,
  parseWikiSearch,
  pickNameIds,
  searchPeople,
  stripDisambiguation,
} from '@/server/people'

const page = (title: string, index: number, qid: string | null, extra: Record<string, unknown> = {}) => ({
  title,
  index,
  description: `desc ${title}`,
  ...(qid ? { pageprops: { wikibase_item: qid } } : {}),
  ...extra,
})

const wikiJson = (pages: unknown[], suggestion?: string) => ({
  query: { pages, ...(suggestion ? { searchinfo: { suggestion } } : {}) },
})

describe('stripDisambiguation', () => {
  it('retire la parenthèse', () => {
    expect(stripDisambiguation('Fabien Barthez (footballeur)')).toBe('Fabien Barthez')
    expect(stripDisambiguation('Zidane')).toBe('Zidane')
  })
})

describe('parseWikiSearch', () => {
  it('trie par index et lit la suggestion', () => {
    const r = parseWikiSearch(
      wikiJson(
        [
          page('B', 2, 'Q2', { thumbnail: { source: 'http://t/b.jpg' }, pageimage: 'B.jpg' }),
          page('A', 1, 'Q1'),
        ],
        'fabien barthez',
      ),
    )
    expect(r.suggestion).toBe('fabien barthez')
    expect(r.pages.map((p) => p.title)).toEqual(['A', 'B'])
    expect(r.pages[0]).toMatchObject({ thumbUrl: null, image: null, qid: 'Q1', description: 'desc A' })
    expect(r.pages[1]).toMatchObject({ thumbUrl: 'http://t/b.jpg', image: 'B.jpg', qid: 'Q2' })
  })
  it('tolère un JSON vide', () => {
    expect(parseWikiSearch({})).toEqual({ pages: [], suggestion: null })
  })
})

describe('parseWikiSearch homonymie', () => {
  it('ignore les pages d homonymie', () => {
    const r = parseWikiSearch(wikiJson([
      page('Martin', 1, 'Q1', { pageprops: { wikibase_item: 'Q1', disambiguation: '' } }),
      page('Martin Fourcade', 2, 'Q2'),
    ]))
    expect(r.pages.map((p) => p.title)).toEqual(['Martin Fourcade'])
  })
})

describe('mergeResults', () => {
  const p = (title: string) => ({ title, description: '', thumbUrl: null, image: null, qid: null, index: 1 })
  it('suggestion en premier, sans doublon, 8 max', () => {
    const primary = ['Roland Barthes', 'Fabien Barthez', 'C', 'D', 'E'].map(p)
    const suggested = ['Fabien Barthez', 'F', 'G', 'H', 'I', 'J'].map(p)
    const m = mergeResults(primary, suggested)
    expect(m[0].title).toBe('Fabien Barthez')
    expect(m.filter((x) => x.title === 'Fabien Barthez')).toHaveLength(1)
    expect(m).toHaveLength(8)
  })
})

const claim = (id: string, rank: string) => ({ rank, mainsnak: { datavalue: { value: { id } } } })

describe('pickNameIds', () => {
  it('préfère preferred et ignore deprecated', () => {
    const r = pickNameIds({
      claims: {
        P735: [claim('Q1', 'deprecated'), claim('Q2', 'normal'), claim('Q3', 'preferred')],
        P734: [claim('Q4', 'deprecated'), claim('Q5', 'normal')],
      },
    })
    expect(r).toEqual({ given: 'Q3', family: 'Q5' })
  })
  it('renvoie null sans claim', () => {
    expect(pickNameIds({ claims: {} })).toEqual({ given: null, family: null })
    expect(pickNameIds(null)).toEqual({ given: null, family: null })
  })
})

describe('labelOf', () => {
  it('fr, sinon en, sinon null', () => {
    expect(labelOf({ labels: { fr: { value: 'Fabien' }, en: { value: 'Fabian' } } })).toBe('Fabien')
    expect(labelOf({ labels: { en: { value: 'Fabian' } } })).toBe('Fabian')
    expect(labelOf({ labels: {} })).toBeNull()
  })
})

describe('namesFor', () => {
  it('utilise les deux libellés', () => {
    expect(namesFor('Zinédine Zidane', 'Zinédine', 'Zidane')).toEqual({ firstName: 'Zinédine', lastName: 'Zidane' })
  })
  it('complète avec le titre quand un seul libellé existe', () => {
    expect(namesFor('Jean-Pierre Papin', 'Jean-Pierre', null)).toEqual({ firstName: 'Jean-Pierre', lastName: 'Papin' })
    expect(namesFor('Michel Platini', null, 'Platini')).toEqual({ firstName: 'Michel', lastName: 'Platini' })
  })
  it('respecte les frontières de mots', () => {
    expect(namesFor('Jeanne Moreau', 'Jean', null)).toEqual({ firstName: 'Jean', lastName: 'Moreau' })
    expect(namesFor('Marine Le Pen', null, 'Le Pen')).toEqual({ firstName: 'Marine', lastName: 'Le Pen' })
  })
  it("gère l'ordre inversé avec un seul libellé", () => {
    expect(namesFor('Platini Michel', 'Michel', null)).toEqual({ firstName: 'Michel', lastName: 'Platini' })
    expect(namesFor('Platini Michel', null, 'Platini')).toEqual({ firstName: 'Michel', lastName: 'Platini' })
  })
  it('repli sur le titre', () => {
    expect(namesFor('Fabien Barthez (footballeur)', null, null)).toEqual({ firstName: 'Fabien', lastName: 'Barthez' })
  })
})

describe('searchPeople', () => {
  const respond = (url: string, wikidataDown: boolean): unknown => {
    const u = new URL(url)
    const p = u.searchParams
    if (u.hostname === 'fr.wikipedia.org') {
      if (p.get('gsrsearch') === 'fabien barthes')
        return wikiJson([page('Roland Barthes', 1, 'Q179109')], 'fabien barthez')
      return wikiJson([page('Fabien Barthez', 1, 'Q1', { pageimage: 'B.jpg', thumbnail: { source: 'http://t/b.jpg' } })])
    }
    if (wikidataDown) throw new Error('down')
    if (p.get('props') === 'claims')
      return {
        entities: {
          Q1: { claims: { P735: [claim('Q10', 'normal')], P734: [claim('Q11', 'normal')] } },
          Q179109: { claims: {} },
        },
      }
    return {
      entities: {
        Q10: { labels: { fr: { value: 'Fabien' } } },
        Q11: { labels: { fr: { value: 'Barthez' } } },
      },
    }
  }
  const mk = (down: boolean) =>
    (async (url: string) => ({ ok: true, json: async () => respond(url, down) })) as unknown as typeof fetch

  it('faute -> suggestion -> Wikidata', async () => {
    const r = await searchPeople('fabien barthes', mk(false), [])
    expect(r[0]).toMatchObject({ title: 'Fabien Barthez', firstName: 'Fabien', lastName: 'Barthez', image: 'B.jpg', thumbUrl: 'http://t/b.jpg' })
    expect(r.map((x) => x.title)).toContain('Roland Barthes')
  })
  it('panne Wikidata -> repli par le titre', async () => {
    const r = await searchPeople('fabien barthes', mk(true), [])
    expect(r[0]).toMatchObject({ title: 'Fabien Barthez', firstName: 'Fabien', lastName: 'Barthez' })
  })
  it('titre sans parenthèse', async () => {
    const f = (async (url: string) => {
      const u = new URL(url)
      const body =
        u.hostname === 'fr.wikipedia.org'
          ? wikiJson([page('Thierry Henry (football)', 1, null)])
          : {}
      return { ok: true, json: async () => body }
    }) as unknown as typeof fetch
    const r = await searchPeople('thierry henry', f, [])
    expect(r[0]).toMatchObject({ title: 'Thierry Henry', firstName: 'Thierry', lastName: 'Henry' })
  })
  it('pas de seconde recherche si la suggestion égale q (casse ignorée)', async () => {
    let calls = 0
    const f = (async (url: string) => {
      if (new URL(url).searchParams.get('gsrsearch')) calls++
      return { ok: true, json: async () => wikiJson([page('Fabien Barthez', 1, null)], 'Fabien Barthez') }
    }) as unknown as typeof fetch
    await searchPeople('fabien barthez', f, [])
    expect(calls).toBe(1)
  })
  const giroud = { id: 'Q1911', name: 'Olivier Giroud', category: 'sport' as const, fame: 89, views: 884, image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Olivier_Giroud_2018.jpg/960px-Olivier_Giroud_2018.jpg' }
  it('saisie partielle : la base d’abord, puis Wikipédia par début de titre et par mots, sans doublon, 12 au plus', async () => {
    const f = (async (url: string) => {
      const sp = new URL(url).searchParams
      const pages = sp.get('gpssearch')
        ? [page('Olivier Giroud', 1, 'Q1911'), page('Olivier Girard', 2, 'Q2')]
        : Array.from({ length: 12 }, (_, i) => page(`Personne ${i}`, i + 1, null))
      return { ok: true, json: async () => (sp.get('props') ? {} : wikiJson(pages)) }
    }) as unknown as typeof fetch
    const r = await searchPeople('olivier gir', f, [giroud])
    expect(r[0]).toMatchObject({ title: 'Olivier Giroud', firstName: 'Olivier', lastName: 'Giroud', image: 'Olivier_Giroud_2018.jpg' })
    expect(r[0].thumbUrl).toContain('250px-Olivier_Giroud_2018.jpg')
    expect(r.filter((x) => x.title === 'Olivier Giroud')).toHaveLength(1)
    expect(r[1].title).toBe('Olivier Girard')
    expect(r).toHaveLength(12)
  })
  it('Wikipédia en panne : les résultats de la base suffisent ; sans eux, erreur', async () => {
    const down = (async () => { throw new Error('down') }) as unknown as typeof fetch
    expect((await searchPeople('giroud', down, [giroud])).map((x) => x.title)).toEqual(['Olivier Giroud'])
    await expect(searchPeople('giroud', down, [])).rejects.toThrow()
  })
})
