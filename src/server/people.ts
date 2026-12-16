import { loadReference } from '@/data/reference'
import { PEOPLE_CATEGORY_LABELS, type RefPerson } from '@/data/reference/types'
import { commonsFile } from '@/lib/generate/swap-pairs'
import { normalizeAnswer } from '@/lib/matching'
import { searchRefPeople } from '@/lib/people-search'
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
/** Propositions affichées au total (base, puis Wikipédia) ; la liste défile. */
export const MAX_PROPOSALS = 12
/** Au plus autant de propositions venues de la base, pour laisser place à Wikipédia. */
const BASE_RESULTS = 6
// Les noms Wikidata sont un bonus (repli sur le titre) : délai court.
const NAMES_TIMEOUT = 3000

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
    // Les pages d'homonymie ne sont pas des personnes.
    if (isObj(p.pageprops) && 'disambiguation' in p.pageprops) continue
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

function claimId(c: Record<string, unknown>): string | null {
  const snak = c.mainsnak
  if (!isObj(snak) || !isObj(snak.datavalue) || !isObj(snak.datavalue.value)) return null
  return str(snak.datavalue.value.id)
}

function pickClaimId(claims: unknown): string | null {
  if (!Array.isArray(claims)) return null
  const valid = claims.filter((c): c is Record<string, unknown> => isObj(c) && c.rank !== 'deprecated')
  const withId = valid.filter((c) => claimId(c) !== null)
  const chosen = withId.find((c) => c.rank === 'preferred') ?? withId[0]
  return chosen ? claimId(chosen) : null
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

/** Retire les mots de `label` des mots de `words` (casse ignorée) ; null si un mot du libellé manque. */
function withoutWords(words: string[], label: string): string[] | null {
  const rest = [...words]
  for (const w of label.split(/\s+/).filter(Boolean)) {
    const i = rest.findIndex((r) => r.toLowerCase() === w.toLowerCase())
    if (i < 0) return null
    rest.splice(i, 1)
  }
  return rest
}

export function namesFor(
  title: string,
  given: string | null,
  family: string | null,
): { firstName: string; lastName: string } {
  const full = stripDisambiguation(title)
  const fallback = splitFullName(full)
  if (given && family) return { firstName: given, lastName: family }
  const words = full.split(/\s+/).filter(Boolean)
  if (given) {
    const rest = withoutWords(words, given)
    return { firstName: given, lastName: rest ? rest.join(' ') : fallback.last }
  }
  if (family) {
    const rest = withoutWords(words, family)
    return { firstName: rest ? rest.join(' ') : fallback.first, lastName: family }
  }
  return { firstName: fallback.first, lastName: fallback.last }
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
  const claimsJson = await getJson(WIKIDATA, { action: 'wbgetentities', ids: qids.join('|'), props: 'claims' }, fetchFn, NAMES_TIMEOUT)
  const entities = entitiesOf(claimsJson)
  const ids = new Map<string, { given: string | null; family: string | null }>()
  for (const q of qids) ids.set(q, pickNameIds(entities[q]))
  const nameIds = [...new Set([...ids.values()].flatMap((v) => [v.given, v.family]).filter((x): x is string => !!x))]
  const labels = new Map<string, string | null>()
  if (nameIds.length) {
    try {
      const labelsJson = await getJson(
        WIKIDATA,
        { action: 'wbgetentities', ids: nameIds.join('|'), props: 'labels', languages: 'fr|en' },
        fetchFn,
        NAMES_TIMEOUT,
      )
      const ents = entitiesOf(labelsJson)
      for (const id of nameIds) labels.set(id, labelOf(ents[id]))
    } catch {
      // Sans libellés : chaque candidat se replie sur son titre.
    }
  }
  for (const [q, v] of ids) {
    out.set(q, { given: v.given ? (labels.get(v.given) ?? null) : null, family: v.family ? (labels.get(v.family) ?? null) : null })
  }
  return out
}

const WIKI_PROPS = {
  prop: 'pageimages|description|pageprops',
  ppprop: 'wikibase_item|disambiguation',
  piprop: 'thumbnail|name',
  pithumbsize: '200',
}

/** Recherche par mots entiers (tolère les fautes : suggestion). */
const wikiSearch = async (q: string, fetchFn: typeof fetch) =>
  parseWikiSearch(
    await getJson(
      WIKI_FR,
      { action: 'query', generator: 'search', gsrsearch: q, gsrlimit: String(MAX_RESULTS), gsrinfo: 'suggestion', ...WIKI_PROPS },
      fetchFn,
    ),
  )

/** Recherche par début de titre : trouve « Olivier Giroud » dès « Olivier Gir », pendant la frappe. */
const wikiPrefix = async (q: string, fetchFn: typeof fetch) =>
  parseWikiSearch(
    await getJson(WIKI_FR, { action: 'query', generator: 'prefixsearch', gpssearch: q, gpslimit: String(MAX_RESULTS), ...WIKI_PROPS }, fetchFn),
  ).pages

/** Miniature légère pour la liste (palier standard de Wikimedia) à partir de la photo de la base. */
const smallThumb = (url: string) => url.replace(/\/960px-([^/]+)$/, '/250px-$1')

function fromBase(p: RefPerson): PersonCandidate {
  const { first, last } = splitFullName(p.name)
  return { title: p.name, description: PEOPLE_CATEGORY_LABELS[p.category], thumbUrl: smallThumb(p.image), image: commonsFile(p.image), firstName: first, lastName: last }
}

async function wikipediaPeople(q: string, fetchFn: typeof fetch): Promise<PersonCandidate[]> {
  const [full, prefix] = await Promise.allSettled([wikiSearch(q, fetchFn), wikiPrefix(q, fetchFn)])
  if (full.status === 'rejected' && prefix.status === 'rejected') throw full.reason
  let pages = full.status === 'fulfilled' ? full.value.pages : []
  const suggestion = full.status === 'fulfilled' ? full.value.suggestion : null
  if (suggestion && suggestion.toLowerCase() !== q.trim().toLowerCase()) {
    // La recherche corrigée est un bonus : sa panne ne doit pas faire échouer la recherche.
    const second = await wikiSearch(suggestion, fetchFn).catch(() => null)
    if (second) pages = mergeResults(pages, second.pages)
  }
  // Début de titre d'abord (ce qu'on est en train de taper), puis les mots entiers.
  const seen = new Set<string>()
  pages = [...(prefix.status === 'fulfilled' ? prefix.value : []), ...pages]
    .filter((p) => (seen.has(p.title) ? false : (seen.add(p.title), true)))
    .slice(0, MAX_PROPOSALS)
  // Une panne de Wikidata ne doit pas faire échouer la recherche : repli sur le titre.
  const names = await wikidataNames(pages, fetchFn).catch(() => new Map<string, { given: string | null; family: string | null }>())
  return pages.map((p) => {
    const n = p.qid ? names.get(p.qid) : undefined
    return {
      title: stripDisambiguation(p.title),
      description: p.description,
      thumbUrl: p.thumbUrl,
      image: p.image,
      ...namesFor(p.title, n?.given ?? null, n?.family ?? null),
    }
  })
}

/**
 * Personnes proposées pendant la frappe : la base d'abord (saisie partielle, connus en France d'abord), puis Wikipédia.
 * Wikipédia en panne : les résultats de la base suffisent ; sans eux, erreur.
 */
export async function searchPeople(
  q: string,
  fetchFn: typeof fetch = fetch,
  base: readonly RefPerson[] = loadReference().people,
): Promise<PersonCandidate[]> {
  const local = searchRefPeople(base, q, BASE_RESULTS).map(fromBase)
  const wiki = await wikipediaPeople(q, fetchFn).catch((e: unknown) => {
    if (local.length === 0) throw e
    return []
  })
  const seen = new Set<string>()
  return [...local, ...wiki]
    .filter((c) => { const k = normalizeAnswer(c.title); return seen.has(k) ? false : (seen.add(k), true) })
    .slice(0, MAX_PROPOSALS)
}
