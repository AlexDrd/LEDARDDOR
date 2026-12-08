/**
 * Construit la base de référence (src/data/reference/*.json) depuis Wikidata / Wikipédia et les listes
 * manuelles de scripts/reference-seeds. Lancer : npm run build:reference (plusieurs minutes, relançable :
 * les requêtes Wikidata sont mises en cache dans scripts/.cache). N'écrit rien dans Supabase.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MIN_COUNTS, refSchemas, type RefAnimal, type RefDatasets, type RefFictional, type RefMonument, type RefPerson, type RefPrice, type RefRecord } from '../src/data/reference/types'
import { normalizeAnswer } from '../src/lib/matching'
import { dominant, sparql, toMeters } from './reference/wikidata'
import { pageImages, thumbUrls } from './reference/wikipedia'
import { ANIMALS } from './reference-seeds/animals'
import { CHARACTERS } from './reference-seeds/characters'
import { POLITICIANS } from './reference-seeds/politicians'
import { FICTIONAL } from './reference-seeds/fictional'
import { WORDS } from './reference-seeds/words'
import { PRICE_EN_FALLBACK, PRICES as PRICES_BASE } from './reference-seeds/prices'
import { PRICE_EXTRA_EN_FALLBACK, PRICES_EXTRA } from './reference-seeds/prices-extra'
import { RECORDS } from './reference-seeds/records'
import { COUNTRIES } from '../src/lib/countries'

const PRICES = [...PRICES_BASE, ...PRICES_EXTRA]
const PRICE_EN: Record<string, string> = { ...PRICE_EN_FALLBACK, ...PRICE_EXTRA_EN_FALLBACK }

const OUT = join(process.cwd(), 'src', 'data', 'reference')
const log = (...a: unknown[]) => console.log('[référence]', ...a)

const wikiUrl = (lang: string, title: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
const stripParen = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '').trim()
const fileOf = (p18: string) => decodeURIComponent(p18.replace(/^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//, '')).replace(/_/g, ' ')
const slug = (s: string) => normalizeAnswer(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const frTitle = (url: string) => decodeURIComponent(url.replace('https://fr.wikipedia.org/wiki/', '')).replace(/_/g, ' ')

function dedupeByName<T extends { name: string }>(rows: T[]): T[] {
  const seen = new Set<string>()
  return rows.filter((r) => {
    const k = normalizeAnswer(r.name)
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

// Occupations interrogées (une requête chacune : les grosses requêtes expirent).
/** Politiques : trop nombreux pour une seule requête (elle expire), découpés par date de naissance. */
const BORN = (from: string, to: string) => `?item wdt:P569 ?born . FILTER(?born >= "${from}-01-01"^^xsd:dateTime && ?born < "${to}-01-01"^^xsd:dateTime)`
/** [occupation, seuil de notoriété (nb de langues Wikipédia), filtre en plus, suffixe du cache]. */
const PEOPLE_OCCUPATIONS: [string, number, string?, string?][] = [
  // cinéma (acteurs et actrices : seuil abaissé pour en avoir plus)
  ['Q33999', 45], ['Q10800557', 45], ['Q10798782', 45], ['Q2526255', 60],
  // musique
  ['Q177220', 60], ['Q639669', 60], ['Q36834', 70], ['Q2252262', 45], ['Q488205', 50],
  // sport
  ['Q937857', 70], ['Q3665646', 50], ['Q10833314', 50], ['Q11513337', 50],
  ['Q10841764', 40], ['Q11338576', 45], ['Q2309784', 50], ['Q10843402', 50], ['Q11607585', 40], ['Q13474373', 40], ['Q10873124', 50],
  // télé et internet : présentateurs, humoristes, mannequins, youtubeurs, streamers, influenceurs
  ['Q947873', 40], ['Q245068', 40], ['Q4610556', 50], ['Q17125263', 8], ['Q57414145', 8], ['Q50279140', 6], ['Q2906862', 8], ['Q2045208', 8],
  // politique : politiques par époque de naissance, chefs d'État, présidents, souverains
  ['Q82955', 60, BORN('0001', '1800'), 'av1800'], ['Q82955', 60, BORN('1800', '1900'), '1800'], ['Q82955', 60, BORN('1900', '1940'), '1900'],
  ['Q82955', 60, BORN('1940', '1950'), '1940s'], // nés après 1950 : la requête expire toujours → liste POLITICIANS
  ['Q48352', 40], ['Q30461', 40], ['Q116', 70],
  // explorateurs et aventuriers
  ['Q11900058', 35], ['Q2873500', 25], ['Q9149093', 30], ['Q11631', 30],
  // histoire, sciences, lettres, arts
  ['Q4964182', 80], ['Q169470', 80], ['Q36180', 90], ['Q1028181', 80], ['Q205375', 60],
]

async function buildPeople(): Promise<RefPerson[]> {
  const found = new Map<string, { name: string; fame: number; file: string; occs: Set<string> }>()
  for (const [occ, min, extra = '', tag = ''] of PEOPLE_OCCUPATIONS) {
    const label = tag ? `${occ}-${tag}` : occ
    const rows = await sparql(`
      SELECT ?item ?article ?s (SAMPLE(?img) AS ?image) (GROUP_CONCAT(DISTINCT ?o; separator="|") AS ?occs) WHERE {
        ?item wdt:P106 wd:${occ}; wikibase:sitelinks ?s . FILTER(?s >= ${min})
        ${extra}
        ?item wdt:P31 wd:Q5; wdt:P18 ?img; wdt:P106 ?o .
        ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> .
      } GROUP BY ?item ?article ?s`, { cacheKey: `people-${label}` }).catch((e: unknown) => {
      // Une occupation qui expire ne bloque pas les autres (relancer plus tard la complète, grâce au cache).
      log(`personnes ${label} : ÉCHEC (${e instanceof Error ? e.message : String(e)})`)
      return [] as Record<string, string>[]
    })
    log(`personnes ${label} : ${rows.length}`)
    for (const r of rows) {
      const prev = found.get(r.item)
      // GROUP_CONCAT rend des URI complètes après la première : ne garder que le QID.
      const occs = new Set([...(prev?.occs ?? []), ...r.occs.split('|').map((o) => o.replace(/^.*\/entity\//, ''))])
      found.set(r.item, { name: stripParen(frTitle(r.article)), fame: Number(r.s), file: fileOf(r.image), occs })
    }
  }
  const all = [...found.entries()].sort((a, b) => b[1].fame - a[1].fame).slice(0, 8000)
  const thumbs = await thumbUrls(all.map(([, p]) => p.file))
  const people: RefPerson[] = []
  for (const [id, p] of all) {
    const image = thumbs.get(p.file)
    if (image) people.push({ id, name: p.name, category: dominant([...p.occs]), fame: p.fame, image })
  }
  // Personnages de manga, jeux vidéo, dessins animés (liste manuelle, images du Wikipédia anglais).
  const imgs = await pageImages(CHARACTERS.map((c) => c.wiki), 'en')
  const fame = await sitelinksOf(CHARACTERS.map((c) => c.wiki), 'en')
  for (const c of CHARACTERS) {
    const image = imgs.get(c.wiki)
    if (!image) { log(`  sans image : ${c.name}`); continue }
    people.push({ id: `seed:${slug(c.name)}`, name: c.name, category: c.category, fame: fame.get(c.wiki) ?? 20, image })
  }
  // Politiques récents (liste manuelle, Wikipédia français) ; ceux déjà trouvés par Wikidata gardent leur fiche (dédoublonnage).
  const polImgs = await pageImages(POLITICIANS.map((x) => x.wiki), 'fr')
  const polFame = await sitelinksOf(POLITICIANS.map((x) => x.wiki), 'fr')
  for (const x of POLITICIANS) {
    const name = x.name ?? x.wiki
    const image = polImgs.get(x.wiki)
    if (!image) { log(`  sans image : ${name}`); continue }
    // Notoriété inconnue (titre redirigé) : 80, ils sont choisis pour être très connus.
    people.push({ id: `seed:${slug(name)}`, name, category: 'politique', fame: polFame.get(x.wiki) ?? 80, image })
  }
  return dedupeByName(people)
}

/** Nombre de langues Wikipédia des articles (notoriété), via Wikidata. */
async function sitelinksOf(titles: string[], lang: 'fr' | 'en'): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  for (let i = 0; i < titles.length; i += 80) {
    const batch = titles.slice(i, i + 80)
    const values = batch.map((t) => `"${t.replace(/"/g, '\\"')}"@${lang}`).join(' ')
    const rows = await sparql(`
      SELECT ?title ?s WHERE {
        VALUES ?title { ${values} }
        ?article schema:name ?title; schema:isPartOf <https://${lang}.wikipedia.org/>; schema:about ?item .
        ?item wikibase:sitelinks ?s .
      }`, { cacheKey: `sitelinks-${lang}-${i}` })
    for (const r of rows) out.set(r.title, Number(r.s))
  }
  return out
}

// Classes de monuments et de constructions remarquables.
const MONUMENT_CLASSES = [
  'Q12518', 'Q11303', 'Q179700', 'Q4989906', 'Q12280', 'Q12323', 'Q39715', 'Q2977', 'Q23413', 'Q12516', 'Q170980',
  'Q32815', 'Q16560', 'Q44539', 'Q641226', 'Q16970', 'Q1440300', 'Q2319498', 'Q18142', 'Q1570262', 'Q24398318', 'Q15243209',
]

async function buildMonuments(): Promise<RefMonument[]> {
  const found = new Map<string, { name: string; fame: number; file: string; heightM: number; country: string; article: string }>()
  for (const cls of MONUMENT_CLASSES) {
    // Une ligne par hauteur (avec son unité) : la conversion en mètres se fait ici, avant de prendre la plus grande.
    const rows = await sparql(`
      SELECT ?item ?article ?s ?image ?amount ?unit ?country WHERE {
        ?item wdt:P31 wd:${cls}; wikibase:sitelinks ?s . FILTER(?s >= 12)
        ?item wdt:P18 ?image; p:P2048 ?st . ?st a wikibase:BestRank; psv:P2048 [ wikibase:quantityAmount ?amount; wikibase:quantityUnit ?unit ] .
        ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> .
        OPTIONAL { ?item wdt:P17 ?c . ?c rdfs:label ?country FILTER(lang(?country) = "fr") }
      }`, { cacheKey: `monuments-v3-${cls}` })
    log(`monuments ${cls} : ${rows.length} lignes`)
    for (const r of rows) {
      const h = toMeters(Number(r.amount), r.unit)
      // Moins de 5 m : une statue de taille humaine (Discobole, Madone de Bruges), pas un monument.
      if (h === null || h < 5 || h > 1000) continue
      const prev = found.get(r.item)
      const heightM = Math.round(Math.max(prev?.heightM ?? 0, h) * 10) / 10
      found.set(r.item, prev ? { ...prev, heightM } : { name: stripParen(frTitle(r.article)), fame: Number(r.s), file: fileOf(r.image), heightM, country: r.country ?? '', article: frTitle(r.article) })
    }
  }
  const all = [...found.entries()].sort((a, b) => b[1].fame - a[1].fame).slice(0, 700)
  const thumbs = await thumbUrls(all.map(([, m]) => m.file))
  return dedupeByName(all.flatMap(([id, m]) => {
    const image = thumbs.get(m.file)
    return image ? [{ id, name: m.name, heightM: m.heightM, country: m.country, fame: m.fame, source: wikiUrl('fr', m.article), image }] : []
  }))
}

/**
 * Animaux : liste manuelle seulement. Les masses de Wikidata ne sont pas fiables (souvent le poids à la naissance
 * seul : oryctérope à 1,9 kg) ; les poids de la liste sont le maximum adulte couramment cité.
 */
async function buildAnimals(): Promise<RefAnimal[]> {
  const imgs = await pageImages(ANIMALS.map((a) => a.wiki), 'fr')
  return dedupeByName(ANIMALS.flatMap((a) => {
    const image = imgs.get(a.wiki)
    if (!image) { log(`  animal sans image : ${a.name}`); return [] }
    return [{ id: `seed:${slug(a.name)}`, name: a.name, weightKg: a.weightKg, source: wikiUrl('fr', a.wiki), image }]
  }))
}

async function buildFictional(): Promise<RefFictional[]> {
  const out: RefFictional[] = []
  for (const lang of ['fr', 'en'] as const) {
    const seeds = FICTIONAL.filter((f) => (f.lang ?? 'en') === lang)
    const imgs = await pageImages(seeds.map((f) => f.wiki), lang)
    for (const f of seeds) {
      const image = imgs.get(f.wiki)
      if (!image) { log(`  personnage sans image : ${f.name}`); continue }
      out.push({ id: `seed:${slug(f.name)}`, name: f.name, heightM: f.heightM, work: f.work, source: wikiUrl(lang, f.wiki), image })
    }
  }
  return dedupeByName(out)
}

function write<K extends keyof RefDatasets>(k: K, rows: RefDatasets[K]): boolean {
  const valid = (rows as unknown[]).filter((r) => refSchemas[k].safeParse([r]).success) as RefDatasets[K]
  const dropped = rows.length - valid.length
  for (const r of rows as { name?: string }[]) if (!refSchemas[k].safeParse([r]).success) log(`  invalide écarté : ${r.name ?? JSON.stringify(r).slice(0, 80)}`)
  writeFileSync(join(OUT, `${k}.json`), JSON.stringify(valid, null, 0).replace(/},{/g, '},\n{') + '\n')
  const ok = valid.length >= MIN_COUNTS[k]
  log(`${k} : ${valid.length} entrées${dropped ? ` (${dropped} invalides écartées)` : ''}${ok ? '' : ` — SOUS LE MINIMUM (${MIN_COUNTS[k]})`}`)
  return ok
}

/** Juste Prix : liste manuelle, image de l'article du Wikipédia français. */
async function buildPrices(): Promise<RefPrice[]> {
  // `en:Titre` : article anglais visé directement (meilleure photo de l'objet que l'article français).
  const enDirect = await pageImages(PRICES.filter((p) => p.wiki.startsWith('en:')).map((p) => p.wiki.slice(3)), 'en')
  const imgs = await pageImages(PRICES.filter((p) => !p.wiki.startsWith('en:')).map((p) => p.wiki), 'fr')
  for (const p of PRICES) if (p.wiki.startsWith('en:') && enDirect.has(p.wiki.slice(3))) imgs.set(p.wiki, enDirect.get(p.wiki.slice(3))!)
  // Article français sans image : essai sur le Wikipédia anglais.
  const missing = [...new Set(PRICES.filter((p) => !imgs.has(p.wiki) && PRICE_EN[p.wiki]).map((p) => PRICE_EN[p.wiki]))]
  const en = await pageImages(missing, 'en')
  const out: RefPrice[] = []
  for (const p of PRICES) {
    const image = imgs.get(p.wiki) ?? (PRICE_EN[p.wiki] ? en.get(PRICE_EN[p.wiki]) : undefined)
    if (!image) { log(`  sans image : ${p.name} (${p.wiki})`); continue }
    const [lang, title] = p.wiki.startsWith('en:') ? ['en', p.wiki.slice(3)] : imgs.has(p.wiki) || !PRICE_EN[p.wiki] ? ['fr', p.wiki] : ['en', PRICE_EN[p.wiki]]
    out.push({ id: `seed:${slug(p.name)}`, name: p.name, price: p.price, theme: p.theme, source: wikiUrl(lang, title), image })
  }
  return dedupeByName(out)
}

const round3 = (n: number) => Number(n.toPrecision(3))

/** Records : listes manuelles (vitesses, hauteurs, profondeurs, longévité) + pays et montagnes depuis Wikidata. */
async function buildRecords(): Promise<RefRecord[]> {
  const out: RefRecord[] = []
  // `en:Titre` : article anglais visé directement (le français n'a qu'une carte ou un logo).
  const lang = (x: { wiki: string }) => (x.wiki.startsWith('en:') ? 'en' : 'fr')
  const title = (x: { wiki: string }) => x.wiki.replace(/^en:/, '')
  const imgs = await pageImages(RECORDS.filter((x) => lang(x) === 'fr').map(title), 'fr')
  const en = await pageImages([...new Set(RECORDS.flatMap((x) => (lang(x) === 'en' ? [title(x)] : !imgs.has(x.wiki) && x.en ? [x.en] : [])))], 'en')
  for (const x of RECORDS) {
    const image = lang(x) === 'en' ? en.get(title(x)) : imgs.get(x.wiki) ?? (x.en ? en.get(x.en) : undefined)
    if (!image) { log(`  record sans image : ${x.name} (${x.wiki})`); continue }
    out.push({ id: `seed:${slug(`${x.set}-${x.name}`)}`, set: x.set, name: x.name, value: x.value, ...(x.anecdote ? { anecdote: x.anecdote } : {}), source: wikiUrl(lang(x), title(x)), image })
  }

  // Pays (États de la liste des drapeaux) : population et superficie (km²) de rang préféré, drapeau en image.
  const names = new Map(COUNTRIES.map((c) => [c.code, c.name]))
  const rows = await sparql(`
    SELECT ?item ?iso ?article ?s ?pop ?date ?area ?unit ?flag WHERE {
      ?item wdt:P297 ?iso; wikibase:sitelinks ?s; wdt:P41 ?flag .
      ?item p:P1082 ?ps . ?ps ps:P1082 ?pop . MINUS { ?ps wikibase:rank wikibase:DeprecatedRank }
      OPTIONAL { ?ps pq:P585 ?date }
      OPTIONAL { ?item p:P2046 ?as . ?as a wikibase:BestRank; psv:P2046 [ wikibase:quantityAmount ?area; wikibase:quantityUnit ?unit ] . }
      ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> .
    }`, { cacheKey: 'records-pays' })
  // Population : la mesure la plus récente (le rang préféré de Wikidata est parfois un vieux recensement).
  const countries = new Map<string, { name: string; fame: number; pop: number; date: string; area?: number; file: string; article: string }>()
  for (const row of rows) {
    const code = row.iso.toLowerCase()
    const name = names.get(code)
    if (!name) continue
    const prev = countries.get(code)
    const area = row.unit === 'Q712226' ? Number(row.area) : prev?.area
    const date = row.date ?? ''
    if (prev && prev.date >= date) { if (area && !prev.area) prev.area = area; continue }
    countries.set(code, { name, fame: Number(row.s), pop: Number(row.pop), date, area, file: fileOf(row.flag), article: frTitle(row.article) })
  }
  log(`records pays : ${countries.size}`)
  const flags = await thumbUrls([...countries.values()].map((c) => c.file))
  for (const [code, c] of countries) {
    const image = flags.get(c.file)
    if (!image) continue
    const base = { name: c.name, fame: c.fame, source: wikiUrl('fr', c.article), image }
    // Arrondis à 3 chiffres significatifs : les chiffres exacts de Wikidata datent parfois de quelques années.
    if (c.pop > 0) out.push({ id: `seed:pop-${code}`, set: 'pays-population', value: round3(c.pop), ...base })
    if (c.area && c.area > 0) out.push({ id: `seed:sup-${code}`, set: 'pays-superficie', value: round3(c.area), ...base })
  }

  // Montagnes et volcans connus : altitude (de rang préféré, convertie en mètres).
  const peaks = await sparql(`
    SELECT ?item ?article ?s ?image ?amount ?unit WHERE {
      VALUES ?cls { wd:Q8502 wd:Q8072 wd:Q207326 }
      ?item wdt:P31 ?cls; wikibase:sitelinks ?s . FILTER(?s >= 20)
      ?item wdt:P18 ?image; p:P2044 ?st . ?st a wikibase:BestRank; psv:P2044 [ wikibase:quantityAmount ?amount; wikibase:quantityUnit ?unit ] .
      ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> .
    }`, { cacheKey: 'records-montagnes' })
  const mountains = new Map<string, { name: string; fame: number; file: string; m: number; article: string }>()
  for (const p of peaks) {
    const m = toMeters(Number(p.amount), p.unit)
    if (m === null || m < 300 || m > 9000 || mountains.has(p.item)) continue
    mountains.set(p.item, { name: stripParen(frTitle(p.article)), fame: Number(p.s), file: fileOf(p.image), m: Math.round(m), article: frTitle(p.article) })
  }
  const top = [...mountains.entries()].sort((a, b) => b[1].fame - a[1].fame).slice(0, 300)
  log(`records montagnes : ${top.length}`)
  const thumbs = await thumbUrls(top.map(([, m]) => m.file))
  for (const [qid, m] of top) {
    const image = thumbs.get(m.file)
    if (image) out.push({ id: qid, set: 'montagnes', name: m.name, value: m.m, fame: m.fame, source: wikiUrl('fr', m.article), image })
  }
  // Doublons de nom au sein d'un même jeu seulement.
  const seen = new Set<string>()
  return out.filter((x) => { const k = `${x.set}|${normalizeAnswer(x.name)}`; if (seen.has(k)) return false; seen.add(k); return true })
}

async function main() {
  const only = process.argv[2]
  const steps: [keyof RefDatasets, () => Promise<RefDatasets[keyof RefDatasets]>][] = [
    ['words', async () => { const seen = new Set<string>(); return WORDS.filter((w) => { const k = normalizeAnswer(w.word); if (seen.has(k)) return false; seen.add(k); return true }) }],
    ['fictional', buildFictional],
    ['animals', buildAnimals],
    ['monuments', buildMonuments],
    ['people', buildPeople],
    ['prices', buildPrices],
    ['records', buildRecords],
  ]
  let ok = true
  for (const [k, run] of steps) {
    if (only && only !== k) continue
    ok = write(k, await run()) && ok
  }
  if (!ok) { console.error('[référence] Au moins un jeu de données est sous son minimum.'); process.exitCode = 1 }
}

void main()
