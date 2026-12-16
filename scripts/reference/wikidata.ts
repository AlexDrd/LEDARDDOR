import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PeopleCategory } from '../../src/data/reference/types'

export const USER_AGENT = 'ledarddor-reference-builder/1.0 (script de construction, usage ponctuel)'
const ENDPOINT = 'https://query.wikidata.org/sparql'
const DEFAULT_CACHE = join(process.cwd(), 'scripts', '.cache')

const LENGTH: Record<string, number> = { Q11573: 1, Q174728: 0.01, Q174789: 0.001, Q3710: 0.3048, Q218593: 0.0254, Q828224: 1000 }

export function toMeters(amount: number, unitQid: string): number | null {
  const f = LENGTH[unitQid]
  return f === undefined ? null : amount * f
}

/** Occupation Wikidata (P106) → catégorie de la Mémoire. */
const OCCUPATIONS: Record<string, PeopleCategory> = {
  // cinéma
  Q33999: 'cinema', Q10800557: 'cinema', Q10798782: 'cinema', Q2526255: 'cinema', Q28389: 'cinema', Q2405480: 'cinema', Q3282637: 'cinema',
  // musique
  Q177220: 'musique', Q639669: 'musique', Q36834: 'musique', Q2252262: 'musique', Q488205: 'musique', Q855091: 'musique',
  Q183945: 'musique', Q486748: 'musique', Q130857: 'musique', Q753110: 'musique', Q158852: 'musique',
  // sport
  Q937857: 'sport', Q3665646: 'sport', Q10833314: 'sport', Q11513337: 'sport', Q378622: 'sport', Q10841764: 'sport',
  Q11338576: 'sport', Q2309784: 'sport', Q10843402: 'sport', Q11774891: 'sport', Q19204627: 'sport', Q10871364: 'sport',
  Q11303721: 'sport', Q14089670: 'sport', Q11607585: 'sport', Q13474373: 'sport', Q628099: 'sport', Q10873124: 'sport',
  Q4009406: 'sport', Q12840545: 'sport', Q6665249: 'sport', Q13381863: 'sport', Q13141064: 'sport', Q2066131: 'sport',
  Q13382576: 'sport', Q15117302: 'sport', Q18515558: 'sport', Q13382355: 'sport', Q15306067: 'sport',
  // télé, internet, humour, mode
  Q947873: 'tele', Q17125263: 'tele', Q245068: 'tele', Q18545066: 'tele', Q4610556: 'tele', Q1930187: 'tele', Q2722764: 'tele',
  Q13590141: 'tele', Q94791573: 'tele', Q57414145: 'tele', Q50279140: 'tele', Q2906862: 'tele', Q2045208: 'tele',
  // politique : politiques, chefs d'État, présidents, souverains, hommes d'État
  Q82955: 'politique', Q116: 'politique', Q48352: 'politique', Q30461: 'politique', Q372436: 'politique',
  // explorateurs, aventuriers, alpinistes, astronautes
  Q11900058: 'aventure', Q2873500: 'aventure', Q9149093: 'aventure', Q11631: 'aventure',
  // histoire, sciences, lettres, arts, militaires, religieux
  Q189290: 'histoire', Q47064: 'histoire', Q4964182: 'histoire', Q39018: 'histoire', Q901: 'histoire',
  Q169470: 'histoire', Q205375: 'histoire', Q36180: 'histoire', Q1028181: 'histoire',
  Q6625963: 'histoire', Q49757: 'histoire', Q593644: 'histoire', Q170790: 'histoire', Q1622272: 'histoire', Q250867: 'histoire',
  Q483501: 'histoire', Q1281618: 'histoire', Q33231: 'histoire', Q644687: 'histoire',
  Q1925963: 'histoire', Q15296811: 'histoire', Q191808: 'histoire', Q219477: 'histoire',
}

export function categoryOf(occupations: string[]): PeopleCategory {
  for (const o of occupations) {
    const c = OCCUPATIONS[o]
    if (c) return c
  }
  return 'autre'
}

/** Métiers secondaires, ignorés pour la catégorie (un producteur ou un scénariste n'est pas « du cinéma » pour le public). */
const SECONDARY = new Set(['Q28389', 'Q3282637', 'Q2405480'])
/** Politiques, chefs d'État, présidents, souverains : « politique » même s'ils ont aussi joué la comédie (Reagan). */
const POLITICAL = new Set(['Q82955', 'Q116', 'Q48352', 'Q30461', 'Q372436'])
/** Égalité de comptage : l'ordre de cette liste tranche (la télé en dernier : un sportif mannequin reste un sportif). */
/** Métiers d'internet : comptent triple (un youtubeur qui chante reste un youtubeur ; un acteur avec une chaîne reste un acteur). */
const INTERNET = new Set(['Q17125263', 'Q57414145', 'Q50279140', 'Q2906862', 'Q2045208', 'Q94791573'])
const TIE_ORDER: PeopleCategory[] = ['sport', 'aventure', 'politique', 'histoire', 'cinema', 'musique', 'tele']

/**
 * Catégorie d'une personne : la politique d'abord (Trump, Reagan ont aussi joué), puis la catégorie la plus
 * représentée parmi les métiers principaux (Camus a été gardien de but, mais surtout écrivain).
 */
export function dominant(occs: string[]): PeopleCategory {
  const cats = occs.filter((o) => !SECONDARY.has(o)).flatMap((o) => Array<PeopleCategory>(INTERNET.has(o) ? 3 : 1).fill(categoryOf([o]))).filter((c) => c !== 'autre')
  if (occs.some((o) => POLITICAL.has(o))) return 'politique'
  const counts = new Map<PeopleCategory, number>()
  for (const c of cats) counts.set(c, (counts.get(c) ?? 0) + 1)
  if (counts.size === 0) return 'autre'
  return [...counts.keys()].sort((a, b) => (counts.get(b)! - counts.get(a)!) || TIE_ORDER.indexOf(a) - TIE_ORDER.indexOf(b))[0]
}

const entity = (v: string) => v.replace(/^https?:\/\/www\.wikidata\.org\/entity\//, '')

export interface SparqlOptions {
  cacheKey: string
  cacheDir?: string
  fetchFn?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

type ClaimOptions = Partial<Omit<SparqlOptions, 'cacheKey'>> & { batch?: number }

/**
 * Parmi `ids`, les QID qui ont la déclaration `claim` (motif SPARQL sur ?item), par lots (URL courte, requête rapide).
 * Les identifiants manuels (`seed:…`) sont ignorés : ils n'ont pas de fiche Wikidata.
 */
async function qidsWith(ids: readonly string[], claim: string, key: string, opts: ClaimOptions): Promise<Set<string>> {
  const qids = ids.filter((id) => /^Q\d+$/.test(id))
  const size = opts.batch ?? 300
  const found = new Set<string>()
  for (let i = 0; i < qids.length; i += size) {
    const values = qids.slice(i, i + size).map((q) => `wd:${q} `).join('')
    const rows = await sparql(`SELECT DISTINCT ?item WHERE { VALUES ?item { ${values}} ?item ${claim} . }`, { ...opts, cacheKey: `${key}-${i}` })
    for (const r of rows) found.add(r.item)
  }
  return found
}

/**
 * Titre de l'article du Wikipédia français de chaque QID, par lots (service de requêtes, mis en cache :
 * l'API de Wikidata refuse vite les appels en rafale).
 */
export async function frTitlesOf(ids: readonly string[], opts: ClaimOptions = {}): Promise<Map<string, string>> {
  const qids = ids.filter((id) => /^Q\d+$/.test(id))
  const size = opts.batch ?? 300
  const out = new Map<string, string>()
  for (let i = 0; i < qids.length; i += size) {
    const values = qids.slice(i, i + size).map((q) => `wd:${q} `).join('')
    const rows = await sparql(
      `SELECT ?item ?article WHERE { VALUES ?item { ${values}} ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> . }`,
      { ...opts, cacheKey: `titres-fr-${i}` },
    )
    for (const r of rows) out.set(r.item, decodeURIComponent(r.article.replace('https://fr.wikipedia.org/wiki/', '')).replace(/_/g, ' '))
  }
  return out
}

/** QID des personnes décédées (date de décès P570 renseignée). */
export const deceasedOf = (ids: readonly string[], opts: ClaimOptions = {}) => qidsWith(ids, 'wdt:P570 ?d', 'deces', opts)
/**
 * QID des personnes que le public français tient pour françaises : nationalité française (P27) et soit nées en France,
 * soit sans autre nationalité (George Clooney, naturalisé, reste américain ; Jean Reno, né à Casablanca, est français).
 */
export async function frenchOf(ids: readonly string[], opts: ClaimOptions = {}): Promise<Set<string>> {
  const citizens = await qidsWith(ids, 'wdt:P27 wd:Q142', 'francais', opts)
  const born = await qidsWith([...citizens], 'wdt:P19/wdt:P17 wd:Q142', 'nes-en-france', opts)
  const other = await qidsWith([...citizens], 'wdt:P27 ?c . FILTER(?c != wd:Q142)', 'autre-nationalite', opts)
  return new Set([...citizens].filter((q) => born.has(q) || !other.has(q)))
}
let lastCall = 0

/**
 * Requête SPARQL, résultats aplatis (`{ variable: valeur }`, entités réduites à leur QID).
 * Pause entre deux requêtes, 4 essais à attente croissante sur 429/5xx, cache disque : une relance ne refait rien.
 */
export async function sparql(query: string, opts: SparqlOptions): Promise<Record<string, string>[]> {
  const dir = opts.cacheDir ?? DEFAULT_CACHE
  const file = join(dir, `${opts.cacheKey}-${createHash('sha1').update(query).digest('hex').slice(0, 8)}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>[]
  const fetchFn = opts.fetchFn ?? fetch
  const sleep = opts.sleep ?? wait
  let lastError = ''
  for (let attempt = 0; attempt < 4; attempt++) {
    const since = Date.now() - lastCall
    if (since < 1500) await sleep(1500 - since)
    lastCall = Date.now()
    const res = await fetchFn(`${ENDPOINT}?query=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/sparql-results+json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(70_000),
    }).catch((e: unknown) => ({ ok: false, status: 0, statusText: String(e) }) as Response)
    if (res.ok) {
      const body = (await res.json()) as { results: { bindings: Record<string, { value: string }>[] } }
      const rows = body.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, entity(v.value)])))
      mkdirSync(dir, { recursive: true })
      writeFileSync(file, JSON.stringify(rows))
      return rows
    }
    lastError = `HTTP ${res.status}`
    if (res.status !== 0 && res.status !== 429 && res.status < 500) break
    await sleep(5000 * 2 ** attempt)
  }
  throw new Error(`Wikidata (${opts.cacheKey}) : ${lastError}`)
}
