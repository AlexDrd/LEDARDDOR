import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { categoryOf, deceasedOf, dominant, frTitlesOf, sparql, toMeters } from '../../scripts/reference/wikidata'
import { cleanThumb, pageImages, pageViews, setPause, thumbUrls } from '../../scripts/reference/wikipedia'

setPause(async () => {})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('conversions d’unités', () => {
  it('longueurs en m', () => {
    expect(toMeters(330, 'Q11573')).toBe(330)
    expect(toMeters(250, 'Q174728')).toBe(2.5)
    expect(toMeters(1, 'Q11570')).toBeNull()
  })
})

describe('categoryOf', () => {
  it('déduit la catégorie de la première occupation reconnue', () => {
    expect(categoryOf(['Q33999'])).toBe('cinema')
    expect(categoryOf(['Q937857'])).toBe('sport')
    expect(categoryOf(['Q177220', 'Q33999'])).toBe('musique')
    expect(categoryOf(['Q99999999', 'Q82955'])).toBe('politique')
    expect(categoryOf([])).toBe('autre')
  })
})

describe('dominant', () => {
  it('politique d’abord, puis le métier principal le plus représenté', () => {
    expect(dominant(['Q33999', 'Q10800557', 'Q82955'])).toBe('politique') // acteur devenu président
    expect(dominant(['Q36180', 'Q6625963', 'Q49757', 'Q937857'])).toBe('histoire') // écrivain, jadis footballeur
    expect(dominant(['Q11631', 'Q189290'])).toBe('aventure') // astronaute et officier : égalité, l'aventure passe devant
    expect(dominant(['Q17125263', 'Q245068'])).toBe('tele') // youtubeur humoriste
    expect(dominant(['Q17125263', 'Q177220', 'Q639669'])).toBe('tele') // youtubeur qui chante
    expect(dominant(['Q33999', 'Q10800557', 'Q10798782', 'Q17125263'])).toBe('cinema') // acteur avec une chaîne
    expect(dominant(['Q937857', 'Q4610556'])).toBe('sport') // footballeur et mannequin
    expect(dominant(['Q33999', 'Q10800557', 'Q177220', 'Q639669'])).toBe('cinema') // égalité cinéma/musique
    expect(dominant(['Q33999', 'Q28389', 'Q3282637', 'Q177220', 'Q639669'])).toBe('musique') // producteur, scénariste ignorés
    expect(dominant(['Q4610556'])).toBe('tele')
    expect(dominant(['Q99999999'])).toBe('autre')
  })
})

describe('sparql', () => {
  it('réessaie sur 429 puis met le résultat en cache', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ref-cache-'))
    let calls = 0
    const fetchFn = (async () => {
      calls++
      return calls === 1 ? json({}, 429) : json({ results: { bindings: [{ item: { value: 'http://www.wikidata.org/entity/Q140' }, n: { value: '3' } }] } })
    }) as typeof fetch
    const opts = { cacheKey: 'test', cacheDir: dir, fetchFn, sleep: async () => {} }
    expect(await sparql('SELECT', opts)).toEqual([{ item: 'Q140', n: '3' }])
    expect(calls).toBe(2)
    expect(await sparql('SELECT', opts)).toEqual([{ item: 'Q140', n: '3' }])
    expect(calls).toBe(2)
  })
})

describe('deceasedOf', () => {
  it('interroge la date de décès par lots de QID et ignore les identifiants manuels', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ref-cache-'))
    const queries: string[] = []
    const fetchFn = (async (url: string) => {
      const q = decodeURIComponent(new URL(url).searchParams.get('query') ?? '')
      queries.push(q)
      const dead = ['Q1', 'Q3'].filter((id) => q.includes(`wd:${id} `))
      return json({ results: { bindings: dead.map((id) => ({ item: { value: `http://www.wikidata.org/entity/${id}` } })) } })
    }) as typeof fetch
    const out = await deceasedOf(['Q1', 'Q2', 'seed:x', 'Q3'], { cacheDir: dir, fetchFn, sleep: async () => {}, batch: 2 })
    expect([...out].sort()).toEqual(['Q1', 'Q3'])
    expect(queries).toHaveLength(2)
    expect(queries.join(' ')).toContain('P570')
    expect(queries.join(' ')).not.toContain('seed')
  })
})

describe('images Wikimedia', () => {
  it('thumbUrls : miniature par fichier, par lots', async () => {
    const urls: string[] = []
    const fetchFn = (async (u: string) => {
      urls.push(u)
      return json({ query: { pages: [
        { title: 'File:Lion waiting in Namibia.jpg', imageinfo: [{ thumburl: 'https://thumb.wikimedia.org/a/960px-Lion.jpg?utm_source=x' }] },
        { title: 'File:Absent.jpg', missing: true },
      ] } })
    }) as typeof fetch
    const m = await thumbUrls(['Lion waiting in Namibia.jpg', 'Absent.jpg'], fetchFn)
    expect(m.get('Lion waiting in Namibia.jpg')).toBe('https://thumb.wikimedia.org/a/960px-Lion.jpg')
    expect(m.has('Absent.jpg')).toBe(false)
    expect(urls).toHaveLength(1)
  })
  it('pageImages : image de page, y compris non libre (pilicense=any)', async () => {
    let url = ''
    let body = ''
    const fetchFn = (async (u: string, init?: RequestInit) => {
      url = u
      body = String(init?.body ?? '')
      return json({ query: {
        normalized: [{ from: 'goku', to: 'Goku' }],
        pages: [{ title: 'Goku', thumbnail: { source: 'https://upload.wikimedia.org/en/goku.png' } }],
      } })
    }) as typeof fetch
    const m = await pageImages(['goku'], 'en', fetchFn)
    expect(m.get('goku')).toBe('https://upload.wikimedia.org/en/goku.png')
    expect(body).toContain('pilicense=any')
    expect(url).toContain('en.wikipedia.org')
  })
})

describe('notoriété en France', () => {
  it('frTitlesOf : titre de l’article français de chaque QID, par le service de requêtes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ref-cache-'))
    let url = ''
    const fetchFn = (async (u: string) => {
      url = u
      return json({ results: { bindings: [{ item: { value: 'http://www.wikidata.org/entity/Q1' }, article: { value: 'https://fr.wikipedia.org/wiki/Jul_(rappeur)' } }] } })
    }) as typeof fetch
    const m = await frTitlesOf(['Q1', 'Q2', 'seed:x'], { cacheDir: dir, fetchFn, sleep: async () => {} })
    expect(m.get('Q1')).toBe('Jul (rappeur)')
    expect(m.has('Q2')).toBe(false)
    expect(url).toContain('query.wikidata.org')
  })
  it('pageViews : moyenne sur 60 jours (jour absent = 0), page introuvable écartée, une requête par article', async () => {
    const urls: string[] = []
    const fetchFn = (async (u: string) => {
      urls.push(u)
      if (u.includes('Inconnu')) return json({}, 404)
      return json({ items: [{ views: 90 }, { views: 30 }] })
    }) as typeof fetch
    const m = await pageViews(['Jul (rappeur)', 'Inconnu'], 'fr', { fetchFn, now: new Date('2026-12-16T10:00:00Z') })
    expect(m.get('Jul (rappeur)')).toBe(2)
    expect(m.has('Inconnu')).toBe(false)
    expect(urls[0]).toBe('https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/fr.wikipedia/all-access/user/Jul_(rappeur)/daily/20261016/20261214')
  })
  it('pageViews : un lot déjà reçu est relu sur le disque, sans nouvel appel', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ref-cache-'))
    let calls = 0
    const fetchFn = (async () => { calls++; return json({ items: [{ views: 2400 }] }) }) as typeof fetch
    expect((await pageViews(['Jul'], 'fr', { fetchFn, cacheDir: dir })).get('Jul')).toBe(40)
    expect((await pageViews(['Jul'], 'fr', { fetchFn, cacheDir: dir })).get('Jul')).toBe(40)
    expect(calls).toBe(1)
  })
})

describe('cleanThumb', () => {
  it('retire les paramètres de suivi et refuse les autres hôtes', () => {
    expect(cleanThumb('https://thumb.wikimedia.org/x/960px-a.jpg?utm_source=c')).toBe('https://thumb.wikimedia.org/x/960px-a.jpg')
    expect(cleanThumb('https://upload.wikimedia.org/x/a.png')).toBe('https://upload.wikimedia.org/x/a.png')
    expect(cleanThumb('https://exemple.com/a.jpg')).toBeNull()
    expect(cleanThumb(undefined)).toBeNull()
  })
})
