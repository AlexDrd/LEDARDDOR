export type ImageCandidate = { thumbUrl: string; url: string; title: string; width: number; height: number }

export const WIKIMEDIA_USER_AGENT = 'party-quiz-image-picker/1.0'

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function pagesOf(json: unknown): unknown[] {
  if (!isObj(json) || !isObj(json.query) || !Array.isArray(json.query.pages)) return []
  return json.query.pages
}

/** Nom de fichier (sans préfixe Fichier:/File:) de la photo principale d'une page fr.wikipedia. */
export function parsePageImage(json: unknown): string | null {
  const page = pagesOf(json)[0]
  if (!isObj(page) || page.missing === true || typeof page.pageimage !== 'string' || !page.pageimage) return null
  return page.pageimage.replace(/^(Fichier|File):/i, '')
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function parseCommonsImages(json: unknown): ImageCandidate[] {
  const entries: { index: number; candidate: ImageCandidate }[] = []
  for (const page of pagesOf(json)) {
    if (!isObj(page) || !Array.isArray(page.imageinfo)) continue
    const info = page.imageinfo[0]
    if (!isObj(info) || typeof info.mime !== 'string' || !ALLOWED_MIMES.has(info.mime)) continue
    const url = typeof info.thumburl === 'string' && info.thumburl ? info.thumburl : info.url
    if (typeof url !== 'string' || !url) continue
    const width = num(info.thumbwidth) ?? num(info.width)
    const height = num(info.thumbheight) ?? num(info.height)
    if (width === undefined || height === undefined) continue
    const rawTitle = typeof page.title === 'string' ? page.title : ''
    entries.push({
      index: num(page.index) ?? Number.POSITIVE_INFINITY,
      candidate: {
        thumbUrl: url.replace('/960px-', '/330px-'),
        url,
        title: rawTitle.replace(/^(File|Fichier):/i, '').replace(/\.[^.]+$/, ''),
        width,
        height,
      },
    })
  }
  entries.sort((a, b) => a.index - b.index)
  return entries.map((e) => e.candidate)
}

export async function getJson(base: string, params: Record<string, string>, fetchFn: typeof fetch, timeoutMs = 8000): Promise<unknown> {
  const qs = new URLSearchParams({ ...params, format: 'json', formatversion: '2' })
  const res = await fetchFn(`${base}?${qs}`, {
    headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`wikimedia : HTTP ${res.status}`)
  return res.json()
}

const WIKI_FR = 'https://fr.wikipedia.org/w/api.php'
const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const IMAGEINFO = { prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '960' }

/** Majuscule à chaque mot (et après un trait d'union) : le paramètre `titles` de frwiki est sensible à la casse. */
export function titleCase(q: string): string {
  return q.replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

async function mainPhotos(q: string, fetchFn: typeof fetch): Promise<ImageCandidate[]> {
  const mainName = parsePageImage(
    await getJson(WIKI_FR, { action: 'query', titles: titleCase(q), redirects: '1', prop: 'pageimages', piprop: 'name' }, fetchFn),
  )
  return mainName
    ? parseCommonsImages(await getJson(COMMONS, { action: 'query', titles: `File:${mainName}`, ...IMAGEINFO }, fetchFn))
    : []
}

export async function searchWikimedia(q: string, fetchFn: typeof fetch = fetch): Promise<ImageCandidate[]> {
  const [mainResult, found] = await Promise.all([
    // Une panne de frwiki (ou de l'infos de la photo principale) ne doit pas faire échouer la recherche.
    mainPhotos(q, fetchFn).catch(() => [] as ImageCandidate[]),
    getJson(
      COMMONS,
      { action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '40', ...IMAGEINFO },
      fetchFn,
    ).then(parseCommonsImages),
  ])
  const seen = new Set<string>()
  return [...mainResult, ...found].filter((c) => (seen.has(c.url) ? false : (seen.add(c.url), true)))
}
