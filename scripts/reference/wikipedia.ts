import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { USER_AGENT } from './wikidata'

const COMMONS = 'https://commons.wikimedia.org/w/api.php'
const wikiApi = (lang: string) => `https://${lang}.wikipedia.org/w/api.php`
/** Largeur des miniatures : un palier standard de Wikimedia (comme l'atelier). */
export const THUMB_WIDTH = 960
const BATCH = 50
let pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Tests : supprime les pauses. */
export function setPause(fn: (ms: number) => Promise<void>) { pause = fn }

/** Miniature Wikimedia sans paramètres de suivi ; null si l'hôte n'est pas Wikimedia. */
export function cleanThumb(url: string | undefined): string | null {
  if (!url) return null
  const m = /^https:\/\/(upload|thumb)\.wikimedia\.org\/[^?#\s]+/.exec(url)
  return m ? m[0] : null
}

const chunks = <T>(xs: T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

async function api(base: string, params: Record<string, string>, fetchFn: typeof fetch): Promise<unknown> {
  const body = new URLSearchParams({ ...params, format: 'json', formatversion: '2', action: 'query' })
  let last = ''
  for (let attempt = 0; attempt < 5; attempt++) {
    // POST : 50 titres accentués dépassent vite la longueur d'URL admise ; pause entre deux appels (limite de débit).
    await pause(attempt === 0 ? 500 : 4000 * 2 ** attempt)
    const res = await fetchFn(base, {
      method: 'POST', body, headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(30_000),
    }).catch((e: unknown) => { last = String(e); return null })
    if (res?.ok) return res.json()
    if (res) last = `HTTP ${res.status}`
    if (res && res.status !== 429 && res.status < 500) break
  }
  throw new Error(`Wikimedia indisponible (${last})`)
}

type Page = { title?: string; missing?: boolean; imageinfo?: { thumburl?: string }[]; thumbnail?: { source?: string } }
type Query = { query?: { pages?: Page[]; normalized?: { from: string; to: string }[] } }

/** Miniature (≤ 960 px, l'original s'il est plus petit) de chaque fichier Commons ; fichiers introuvables absents. */
export async function thumbUrls(files: string[], fetchFn: typeof fetch = fetch): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const batch of chunks([...new Set(files)], BATCH)) {
    const body = (await api(COMMONS, {
      titles: batch.map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: String(THUMB_WIDTH),
    }, fetchFn)) as Query
    const byTitle = new Map((body.query?.pages ?? []).map((p) => [p.title?.replace(/^File:/, '').replace(/_/g, ' ') ?? '', p]))
    for (const f of batch) {
      const url = cleanThumb(byTitle.get(f.replace(/_/g, ' '))?.imageinfo?.[0]?.thumburl)
      if (url) out.set(f, url)
    }
  }
  return out
}

/**
 * Image principale de chaque article (titres exacts), y compris les images non libres (`pilicense=any`) :
 * les personnages de manga et de jeux vidéo n'ont souvent que celles-là, sur le Wikipédia anglais.
 */
export async function pageImages(titles: string[], lang: 'fr' | 'en', fetchFn: typeof fetch = fetch): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const batch of chunks([...new Set(titles)], BATCH)) {
    const body = (await api(wikiApi(lang), {
      titles: batch.join('|'), prop: 'pageimages', piprop: 'thumbnail', pithumbsize: String(THUMB_WIDTH), pilicense: 'any', redirects: '1',
    }, fetchFn)) as Query & { query?: { redirects?: { from: string; to: string }[] } }
    const rename = new Map<string, string>()
    for (const n of [...(body.query?.normalized ?? []), ...((body.query as { redirects?: { from: string; to: string }[] })?.redirects ?? [])]) rename.set(n.from, n.to)
    const byTitle = new Map((body.query?.pages ?? []).map((p) => [p.title ?? '', p]))
    for (const t of batch) {
      let key = t
      for (let i = 0; i < 3 && rename.has(key); i++) key = rename.get(key)!
      const url = cleanThumb(byTitle.get(key)?.thumbnail?.source)
      if (url) out.set(t, url)
    }
  }
  return out
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '')
const DAY = 86_400_000

/**
 * Visites quotidiennes moyennes de chaque article sur les 60 jours complets avant hier (un jour sans visite compte 0) ;
 * articles introuvables absents. API de statistiques de Wikimedia, une requête par article, 2 à la fois : elle refuse
 * (429) les rafales, on attend alors une minute. Long (près d'une heure pour 10 000 articles) mais reprenable :
 * cache disque par lot de 50 (`cacheDir`).
 */
export async function pageViews(
  titles: string[],
  lang: 'fr' | 'en',
  o: { fetchFn?: typeof fetch; cacheDir?: string; progress?: (done: number, total: number) => void; now?: Date } = {},
): Promise<Map<string, number>> {
  const fetchFn = o.fetchFn ?? fetch
  const now = o.now ?? new Date()
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const end = ymd(new Date(today - 2 * DAY))
  const start = ymd(new Date(today - 61 * DAY))
  const one = async (title: string): Promise<number | null> => {
    const path = encodeURIComponent(title.replace(/ /g, '_')).replace(/%28/g, '(').replace(/%29/g, ')')
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${lang}.wikipedia/all-access/user/${path}/daily/${start}/${end}`
    for (let attempt = 0; attempt < 6; attempt++) {
      if (attempt) await pause(60_000)
      const res = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) }).catch(() => null)
      if (res?.ok) {
        const body = (await res.json()) as { items?: { views?: number }[] }
        return Math.round((body.items ?? []).reduce((a, x) => a + (x.views ?? 0), 0) / 60)
      }
      if (res?.status === 404) return null
    }
    throw new Error(`Visites Wikimedia indisponibles (${title})`)
  }
  const out = new Map<string, number>()
  const batches = chunks([...new Set(titles)], BATCH)
  for (const [n, batch] of batches.entries()) {
    if (n % 20 === 0) o.progress?.(n, batches.length)
    const file = o.cacheDir && join(o.cacheDir, `vues-${lang}-${start}-${createHash('sha1').update(batch.join('|')).digest('hex').slice(0, 12)}.json`)
    let got: Record<string, number> = {}
    if (file && existsSync(file)) got = JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>
    else {
      for (const group of chunks(batch, 2)) {
        const views = await Promise.all(group.map(one))
        group.forEach((t, i) => { if (views[i] !== null) got[t] = views[i]! })
        await pause(250)
      }
      if (file) {
        mkdirSync(o.cacheDir!, { recursive: true })
        writeFileSync(file, JSON.stringify(got))
      }
    }
    for (const [t, v] of Object.entries(got)) out.set(t, v)
  }
  return out
}
