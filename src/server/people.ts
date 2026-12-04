import { splitFullName } from '@/lib/person-name'
import { getJson } from '@/server/wikimedia'

export type PersonCandidate = {
  title: string
  description: string
  thumbUrl: string | null
  image: string | null
  firstName: string
  lastName: string
}

export type WikiPage = {
  title: string
  description: string
  thumbUrl: string | null
  image: string | null
  qid: string | null
  index: number
}

const WIKI_FR = 'https://fr.wikipedia.org/w/api.php'
const WIKIDATA = 'https://www.wikidata.org/w/api.php'
const MAX_RESULTS = 8

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

export function stripDisambiguation(title: string): string {
  return title.replace(/\s*\([^)]*\)\s*$/, '').trim()
}

export function parseWikiSearch(json: unknown): { pages: WikiPage[]; suggestion: string | null } {
  const query = isObj(json) && isObj(json.query) ? json.query : null
  const rawPages = query && Array.isArray(query.pages) ? query.pages : []
  const pages: WikiPage[] = []
  for (const p of rawPages) {
    if (!isObj(p)) continue
    const title = str(p.title)
    if (!title) continue
    pages.push({
      title,
      description: str(p.description) ?? '',
      thumbUrl: isObj(p.thumbnail) ? str(p.thumbnail.source) : null,
      image: str(p.pageimage),
      qid: isObj(p.pageprops) ? str(p.pageprops.wikibase_item) : null,
      index: typeof p.index === 'number' ? p.index : Number.POSITIVE_INFINITY,
    })
  }
  pages.sort((a, b) => a.index - b.index)
  const suggestion = query && isObj(query.searchinfo) ? str(query.searchinfo.suggestion) : null
  return { pages, suggestion }
}

export function mergeResults(primary: WikiPage[], suggested: WikiPage[]): WikiPage[] {
  const seen = new Set<string>()
  return [...suggested, ...primary]
    .filter((p) => (seen.has(p.title) ? false : (seen.add(p.title), true)))
    .slice(0, MAX_RESULTS)
}

function pickClaimId(claims: unknown): string | null {
  if (!Array.isArray(claims)) return null
  const valid = claims.filter((c): c is Record<string, unknown> => isObj(c) && c.rank !== 'deprecated')
  const chosen = valid.find((c) => c.rank === 'preferred') ?? valid[0]
  if (!chosen || !isObj(chosen.mainsnak) || !isObj(chosen.mainsnak.datavalue) || !isObj(chosen.mainsnak.datavalue.value)) return null
  return str(chosen.mainsnak.datavalue.value.id)
}

export function pickNameIds(entity: unknown): { given: string | null; family: string | null } {
  const claims = isObj(entity) && isObj(entity.claims) ? entity.claims : {}
  return { given: pickClaimId(claims.P735), family: pickClaimId(claims.P734) }
}

export function labelOf(entity: unknown): string | null {
  const labels = isObj(entity) && isObj(entity.labels) ? entity.labels : {}
  const get = (lang: string) => (isObj(labels[lang]) ? str(labels[lang].value) : null)
  return get('fr') ?? get('en')
}

export function namesFor(
  title: string,
  given: string | null,
  family: string | null,
): { firstName: string; lastName: string } {
  const full = stripDisambiguation(title)
  if (given && family) return { firstName: given, lastName: family }
  if (given) {
    const rest = full.startsWith(given) ? full.slice(given.length).trim() : splitFullName(full).last
    return { firstName: given, lastName: rest }
  }
  if (family) {
    const rest = full.endsWith(family) ? full.slice(0, full.length - family.length).trim() : splitFullName(full).first
    return { firstName: rest, lastName: family }
  }
  const { first, last } = splitFullName(full)
  return { firstName: first, lastName: last }
}

const entitiesOf = (json: unknown): Record<string, unknown> =>
  isObj(json) && isObj(json.entities) ? json.entities : {}

async function wikidataNames(
  pages: WikiPage[],
  fetchFn: typeof fetch,
): Promise<Map<string, { given: string | null; family: string | null }>> {
  const out = new Map<string, { given: string | null; family: string | null }>()
  const qids = [...new Set(pages.map((p) => p.qid).filter((q): q is string => !!q))]
  if (!qids.length) return out
  const claimsJson = await getJson(WIKIDATA, { action: 'wbgetentities', ids: qids.join('|'), props: 'claims' }, fetchFn)
  const entities = entitiesOf(claimsJson)
  const ids = new Map<string, { given: string | null; family: string | null }>()
  for (const q of qids) ids.set(q, pickNameIds(entities[q]))
  const nameIds = [...new Set([...ids.values()].flatMap((v) => [v.given, v.family]).filter((x): x is string => !!x))]
  const labels = new Map<string, string | null>()
  if (nameIds.length) {
    const labelsJson = await getJson(
      WIKIDATA,
      { action: 'wbgetentities', ids: nameIds.join('|'), props: 'labels', languages: 'fr|en' },
      fetchFn,
    )
    const ents = entitiesOf(labelsJson)
    for (const id of nameIds) labels.set(id, labelOf(ents[id]))
  }
  for (const [q, v] of ids) {
    out.set(q, { given: v.given ? (labels.get(v.given) ?? null) : null, family: v.family ? (labels.get(v.family) ?? null) : null })
  }
  return out
}

const wikiSearch = async (q: string, fetchFn: typeof fetch) =>
  parseWikiSearch(
    await getJson(
      WIKI_FR,
      {
        action: 'query',
        generator: 'search',
        gsrsearch: q,
        gsrlimit: String(MAX_RESULTS),
        gsrinfo: 'suggestion',
        prop: 'pageimages|description|pageprops',
        ppprop: 'wikibase_item',
        piprop: 'thumbnail|name',
        pithumbsize: '200',
      },
      fetchFn,
    ),
  )

export async function searchPeople(q: string, fetchFn: typeof fetch = fetch): Promise<PersonCandidate[]> {
  const first = await wikiSearch(q, fetchFn)
  let pages = first.pages
  if (first.suggestion && first.suggestion.toLowerCase() !== q.trim().toLowerCase()) {
    // La recherche corrigée est un bonus : sa panne ne doit pas faire échouer la recherche.
    const second = await wikiSearch(first.suggestion, fetchFn).catch(() => null)
    if (second) pages = mergeResults(first.pages, second.pages)
  }
  pages = pages.slice(0, MAX_RESULTS)
  // Une panne de Wikidata ne doit pas faire échouer la recherche : repli sur le titre.
  const names = await wikidataNames(pages, fetchFn).catch(() => new Map<string, { given: string | null; family: string | null }>())
  return pages.map((p) => {
    const n = p.qid ? names.get(p.qid) : undefined
    return {
      title: p.title,
      description: p.description,
      thumbUrl: p.thumbUrl,
      image: p.image,
      ...namesFor(p.title, n?.given ?? null, n?.family ?? null),
    }
  })
}
