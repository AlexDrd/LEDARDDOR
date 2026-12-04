import { describe, expect, it } from 'vitest'
import { parseCommonsImages, parsePageImage, searchWikimedia, WIKIMEDIA_USER_AGENT } from '@/server/wikimedia'

const page = (title: string, index: number | undefined, mime: string, extra: Record<string, unknown> = {}) => ({
  title,
  ...(index === undefined ? {} : { index }),
  imageinfo: [
    {
      url: `https://upload.wikimedia.org/orig/${title}`,
      thumburl: `https://upload.wikimedia.org/thumb/a/ab/${title}/960px-${title}`,
      thumbwidth: 960,
      thumbheight: 640,
      width: 3000,
      height: 2000,
      mime,
      ...extra,
    },
  ],
})

describe('parsePageImage', () => {
  it('lit le nom de la photo principale', () => {
    expect(parsePageImage({ query: { pages: [{ title: 'Mimie Mathy', pageimage: 'Mimie_Mathy_2015.jpg' }] } })).toBe(
      'Mimie_Mathy_2015.jpg',
    )
  })
  it('renvoie null sans article ou entrée invalide', () => {
    expect(parsePageImage({ query: { pages: [{ title: 'Xyz', missing: true }] } })).toBeNull()
    expect(parsePageImage({})).toBeNull()
    expect(parsePageImage(null)).toBeNull()
  })
})

describe('parseCommonsImages', () => {
  it('trie par index croissant', () => {
    const r = parseCommonsImages({ query: { pages: [page('File:B.jpg', 2, 'image/jpeg'), page('File:A.jpg', 1, 'image/jpeg')] } })
    expect(r.map((c) => c.title)).toEqual(['A', 'B'])
  })
  it('place les pages sans index en dernier', () => {
    const r = parseCommonsImages({ query: { pages: [page('File:N.jpg', undefined, 'image/jpeg'), page('File:A.jpg', 5, 'image/jpeg')] } })
    expect(r.map((c) => c.title)).toEqual(['A', 'N'])
  })
  it('exclut svg et tiff', () => {
    const r = parseCommonsImages({
      query: { pages: [page('File:a.svg', 1, 'image/svg+xml'), page('File:b.tif', 2, 'image/tiff'), page('File:c.png', 3, 'image/png')] },
    })
    expect(r.map((c) => c.title)).toEqual(['c'])
  })
  it('construit thumbUrl en 330px, url et dimensions moyennes', () => {
    const [c] = parseCommonsImages({ query: { pages: [page('File:X.jpg', 1, 'image/jpeg')] } })
    expect(c.thumbUrl.endsWith('/330px-File:X.jpg')).toBe(true)
    expect(c.url).toContain('/960px-')
    expect([c.width, c.height]).toEqual([960, 640])
  })
  it('retombe sur url et width/height sans miniature', () => {
    const [c] = parseCommonsImages({
      query: { pages: [{ title: 'File:S.jpg', index: 1, imageinfo: [{ url: 'https://x/S.jpg', width: 400, height: 300, mime: 'image/jpeg' }] }] },
    })
    expect(c).toMatchObject({ url: 'https://x/S.jpg', thumbUrl: 'https://x/S.jpg', width: 400, height: 300 })
  })
  it('retire le préfixe File: et l\'extension', () => {
    const [c] = parseCommonsImages({ query: { pages: [page('File:Teddy Riner 2012.jpg', 1, 'image/jpeg')] } })
    expect(c.title).toBe('Teddy Riner 2012')
  })
  it('ignore les entrées malformées', () => {
    const r = parseCommonsImages({ query: { pages: [{ title: 'File:n.jpg', index: 1 }, 'x', null, { title: 'File:u.jpg', imageinfo: [{ mime: 'image/jpeg' }] }] } })
    expect(r).toEqual([])
    expect(parseCommonsImages({})).toEqual([])
  })
})

describe('searchWikimedia', () => {
  const make = (missing: boolean, ok = true, failHost?: string) => {
    const calls: { url: URL; headers: Record<string, string> }[] = []
    const fakeFetch = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input))
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> })
      let body: unknown = {}
      if (url.hostname === 'fr.wikipedia.org') {
        body = { query: { pages: [missing ? { title: 'Mimie Mathy', missing: true } : { title: 'Mimie Mathy', pageimage: 'Main.jpg' }] } }
      } else if (url.searchParams.get('generator') === 'search') {
        body = { query: { pages: [page('File:Main.jpg', 1, 'image/jpeg'), page('File:Other.jpg', 2, 'image/jpeg')] } }
      } else {
        body = { query: { pages: [page('File:Main.jpg', 1, 'image/jpeg')] } }
      }
      return { ok: ok && url.hostname !== failHost, status: 500, json: async () => body } as Response
    }) as unknown as typeof fetch
    return { fakeFetch, calls }
  }

  it('met la photo principale en premier sans doublon', async () => {
    const { fakeFetch, calls } = make(false)
    const r = await searchWikimedia('Mimie Mathy', fakeFetch)
    expect(r.map((c) => c.title)).toEqual(['Main', 'Other'])
    expect(calls).toHaveLength(3)
    for (const c of calls) expect(c.headers['User-Agent']).toBe(WIKIMEDIA_USER_AGENT)
    expect(WIKIMEDIA_USER_AGENT).toBe('party-quiz-image-picker/1.0')
  })
  it('sans article, ne fait pas la requête d\'infos', async () => {
    const { fakeFetch, calls } = make(true)
    const r = await searchWikimedia('Mimie Mathy', fakeFetch)
    expect(r.map((c) => c.title)).toEqual(['Main', 'Other'])
    expect(calls).toHaveLength(2)
  })
  it('met une majuscule à chaque mot du titre frwiki, traits d union compris', async () => {
    const a = make(true)
    await searchWikimedia('mimie mathy', a.fakeFetch)
    expect(a.calls.find((c) => c.url.hostname === 'fr.wikipedia.org')?.url.searchParams.get('titles')).toBe('Mimie Mathy')
    const b = make(true)
    await searchWikimedia('jean-claude van damme', b.fakeFetch)
    expect(b.calls.find((c) => c.url.hostname === 'fr.wikipedia.org')?.url.searchParams.get('titles')).toBe('Jean-Claude Van Damme')
  })
  it('une panne de frwiki ne fait pas échouer la recherche', async () => {
    const r = await searchWikimedia('Mimie Mathy', make(false, true, 'fr.wikipedia.org').fakeFetch)
    expect(r.map((c) => c.title)).toEqual(['Main', 'Other'])
  })
  it('rejette si Commons échoue', async () => {
    await expect(searchWikimedia('x', make(false, true, 'commons.wikimedia.org').fakeFetch)).rejects.toThrow()
  })
  it('rejette si Wikimedia répond en erreur', async () => {
    await expect(searchWikimedia('x', make(false, false).fakeFetch)).rejects.toThrow()
  })
})
