/**
 * Construit la base de référence (src/data/reference/*.json) depuis Wikidata / Wikipédia et les listes
 * manuelles de scripts/reference-seeds. Lancer : npm run build:reference (plusieurs minutes, relançable :
 * les requêtes Wikidata sont mises en cache dans scripts/.cache). N'écrit rien dans Supabase.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MIN_COUNTS, refSchemas, type RefAnimal, type RefDatasets, type RefFictional, type RefMonument, type RefPerson, type RefPongiste, type RefPrice, type RefRecord } from '../src/data/reference/types'
import { normalizeAnswer } from '../src/lib/matching'
import { USER_AGENT, deceasedOf, dominant, frTitlesOf, frenchOf, sparql, toMeters } from './reference/wikidata'
import { pageImages, pageViews, thumbUrls } from './reference/wikipedia'
import { ANIMALS } from './reference-seeds/animals'
import { CHARACTERS } from './reference-seeds/characters'
import { POLITICIANS } from './reference-seeds/politicians'
import { FICTIONAL } from './reference-seeds/fictional'
import { WORDS } from './reference-seeds/words'
import { PRICE_EN_FALLBACK, PRICES as PRICES_BASE } from './reference-seeds/prices'
import { PRICE_EXTRA_EN_FALLBACK, PRICES_EXTRA } from './reference-seeds/prices-extra'
import { RECORDS } from './reference-seeds/records'
import { COUNTRIES } from '../src/lib/countries'
import { EAST_ASIA_TEAMS, teamCountry } from '../src/lib/pongistes'
import { PONGISTES_LOCAL } from './reference-seeds/pongistes'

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

type Found = Map<string, { name: string; fame: number; file: string; occs: Set<string> }>

/** Personnes d'une liste d'occupations (une requête chacune ; `extra` = filtre SPARQL en plus pour toutes), fusionnées dans `found`. */
async function queryPeople(list: readonly [string, number, string?, string?][], found: Found, extra = '', prefix = 'people'): Promise<void> {
  for (const [occ, min, own = '', tag = ''] of list) {
    const label = tag ? `${occ}-${tag}` : occ
    const rows = await sparql(`
      SELECT ?item ?article ?s (SAMPLE(?img) AS ?image) (GROUP_CONCAT(DISTINCT ?o; separator="|") AS ?occs) WHERE {
        ?item wdt:P106 wd:${occ}; wikibase:sitelinks ?s . FILTER(?s >= ${min})
        ${own}${extra}
        ?item wdt:P31 wd:Q5; wdt:P18 ?img; wdt:P106 ?o .
        ?article schema:about ?item; schema:isPartOf <https://fr.wikipedia.org/> .
      } GROUP BY ?item ?article ?s`, { cacheKey: `${prefix}-${label}` }).catch((e: unknown) => {
      // Une occupation qui expire ne bloque pas les autres (relancer plus tard la complète, grâce au cache).
      log(`${prefix} ${label} : ÉCHEC (${e instanceof Error ? e.message : String(e)})`)
      return [] as Record<string, string>[]
    })
    log(`${prefix} ${label} : ${rows.length}`)
    for (const r of rows) {
      const prev = found.get(r.item)
      // GROUP_CONCAT rend des URI complètes après la première : ne garder que le QID.
      const occs = new Set([...(prev?.occs ?? []), ...r.occs.split('|').map((o) => o.replace(/^.*\/entity\//, ''))])
      found.set(r.item, { name: stripParen(frTitle(r.article)), fame: Number(r.s), file: fileOf(r.image), occs })
    }
  }
}

/**
 * Français vivants (nés après 1920, sans date de décès), seuil de notoriété bien plus bas : la base est faite
 * sur la notoriété internationale (nombre de langues Wikipédia) et laisserait de côté les vedettes connues surtout en France.
 */
const FRENCH_OCCUPATIONS: [string, number][] = [
  ['Q33999', 12], ['Q10800557', 12], ['Q10798782', 12], ['Q2526255', 15], // cinéma
  ['Q177220', 12], ['Q639669', 15], ['Q36834', 20], ['Q2252262', 10], ['Q488205', 12], // musique
  ['Q937857', 25], ['Q3665646', 20], ['Q10833314', 20], ['Q11513337', 20], ['Q10841764', 15], ['Q11338576', 15],
  ['Q2309784', 25], ['Q10843402', 15], ['Q11607585', 15], ['Q13474373', 15], ['Q10873124', 15], // sport
  ['Q947873', 8], ['Q245068', 8], ['Q4610556', 15], ['Q17125263', 4], ['Q57414145', 4], ['Q50279140', 4], ['Q2906862', 4], ['Q2045208', 4], // télé, internet
  ['Q82955', 20], ['Q11900058', 10], ['Q2873500', 10], ['Q11631', 10], // politique, aventure
  ['Q4964182', 30], ['Q169470', 30], ['Q36180', 30], ['Q1028181', 30], // histoire, sciences, lettres, arts
]
const FRENCH_ALIVE = `?item wdt:P27 wd:Q142; wdt:P569 ?born . FILTER(?born >= "1920-01-01"^^xsd:dateTime) FILTER NOT EXISTS { ?item wdt:P570 ?dead }`

/** Ajoute à `people` les Français vivants absents (catégorie connue seulement), photo comprise. */
async function addFrench(people: RefPerson[]): Promise<RefPerson[]> {
  const found: Found = new Map()
  await queryPeople(FRENCH_OCCUPATIONS, found, FRENCH_ALIVE, 'francais-vivants')
  const known = new Set(people.flatMap((p) => [p.id, normalizeAnswer(p.name)]))
  const fresh = [...found.entries()].filter(([id, p]) => !known.has(id) && !known.has(normalizeAnswer(p.name)) && dominant([...p.occs]) !== 'autre')
  const thumbs = await thumbUrls(fresh.map(([, p]) => p.file))
  const added = fresh.flatMap(([id, p]) => {
    const image = thumbs.get(p.file)
    return image ? [{ id, name: p.name, category: dominant([...p.occs]), fame: p.fame, image }] : []
  })
  log(`français vivants ajoutés : ${added.length}`)
  return dedupeByName([...people, ...added])
}

async function buildPeople(): Promise<RefPerson[]> {
  const found: Found = new Map()
  await queryPeople(PEOPLE_OCCUPATIONS, found)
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
  return markPeople(await addFrench(dedupeByName(people)))
}

/**
 * Marque les personnes décédées (`dead`), françaises (`fr`) et leur notoriété en France (`views`), pour que le Swap Face
 * tire surtout des vivants connus des Français : Wikidata pour les QID, la liste manuelle pour les politiques sans fiche.
 */
async function markPeople(people: RefPerson[]): Promise<RefPerson[]> {
  const ids = people.map((p) => p.id)
  const dead = await deceasedOf(ids)
  const french = await frenchOf(ids)
  const seeds = new Map(POLITICIANS.map((x) => [`seed:${slug(x.name ?? x.wiki)}`, x]))
  log('titres des articles français…')
  const titles = await frTitlesOf(ids)
  for (const [id, x] of seeds) titles.set(id, x.wiki)
  log(`visites Wikipédia de ${titles.size} articles (long : près d'une heure sans cache)…`)
  const views = await pageViews([...titles.values()], 'fr', {
    cacheDir: join(process.cwd(), 'scripts', '.cache'),
    progress: (done, total) => log(`  visites : lot ${done} sur ${total}`),
  })
  const out = people.map(({ id, name, category, fame, image }): RefPerson => {
    const p = { id, name, category, fame, image }
    const seed = seeds.get(id)
    const v = views.get(titles.get(id) ?? '')
    return {
      ...p,
      ...(v !== undefined ? { views: v } : {}),
      ...((seed ? seed.dead : dead.has(p.id)) ? { dead: true as const } : {}),
      ...((seed ? seed.fr : french.has(p.id)) ? { fr: true as const } : {}),
    }
  })
  log(`personnes : ${out.filter((p) => p.dead).length} décédées, ${out.filter((p) => p.fr).length} françaises, sur ${out.length}`)
  return out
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
    out.push({ id: `seed:${slug(`${x.set}-${x.name}`)}`, set: x.set, ...(x.kind ? { kind: x.kind } : {}), name: x.name, value: x.value, ...(x.anecdote ? { anecdote: x.anecdote } : {}), source: wikiUrl(lang(x), title(x)), image })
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

// ———————————————————————————— Le jeu du raciste ————————————————————————————

interface IttfRow { IttfId: string; PlayerName: string; CountryCode: string; CurrentRank: string }
const ITTF_URL = (sub: 'MS' | 'WS') =>
  `https://wttcmsapigateway-new.azure-api.net/internalttu/RankingsCurrentWeek/CurrentWeek/GetRankingIndividuals?CategoryCode=SEN&SubEventCode=${sub}&StartRank=1&EndRank=200`

/** Semaine ISO (« 2026-W50 ») : le classement ITTF est mis en cache une semaine. */
function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const week = Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

/** Top 200 mondial ITTF (simple messieurs ou dames) de la semaine. */
async function ittfTop(sub: 'MS' | 'WS'): Promise<IttfRow[]> {
  const file = join(process.cwd(), 'scripts', '.cache', `ittf-${sub}-${isoWeek(new Date())}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as IttfRow[]
  const res = await fetch(ITTF_URL(sub), { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`Classement ITTF ${sub} indisponible (HTTP ${res.status})`)
  const rows = ((await res.json()) as { Result?: IttfRow[] }).Result ?? []
  if (rows.length < 100) throw new Error(`Classement ITTF ${sub} incomplet (${rows.length} joueurs)`)
  mkdirSync(join(process.cwd(), 'scripts', '.cache'), { recursive: true })
  writeFileSync(file, JSON.stringify(rows))
  return rows
}

/** Associations ITTF hors norme ISO : nations britanniques. */
const IOC_EXTRA: Record<string, string> = { ENG: 'gb-eng', WAL: 'gb-wls', SCO: 'gb-sct' }
/** Pays historiques sans code ISO : République de Chine (1912-1949), URSS… ramenés au pays actuel quand c'est sans ambiguïté. */
const HISTORIC_ISO: Record<string, string> = { Q13426199: 'cn' }
const qids = (v: string | undefined) => (v ?? '').match(/Q\d+/g) ?? []
/** Clés de comparaison d'un nom : mots triés, puis mots triés collés (« Jia Nan YUAN » = « Yuan Jianan »). */
const nameKeys = (s: string) => {
  const words = normalizeAnswer(s).replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean).sort()
  return [words.join(' '), words.join('')]
}

/** Le jeu du raciste ne garde que le top N mondial actuel (hommes et femmes) : pièges comme leurres. */
const PONGISTES_TOP = 100

async function buildPongistes(): Promise<RefPongiste[]> {
  const countries = await sparql(`
    SELECT ?c ?iso ?ioc ?label WHERE {
      ?c wdt:P297 ?iso .
      OPTIONAL { ?c wdt:P984 ?ioc }
      OPTIONAL { ?c rdfs:label ?label FILTER(LANG(?label) = "fr") }
    }`, { cacheKey: 'pongistes-pays' })
  const isoOf = new Map<string, string>(Object.entries(HISTORIC_ISO))
  const iocToIso = new Map<string, string>(Object.entries(IOC_EXTRA))
  const labelOf = new Map<string, string>()
  for (const c of countries) {
    const iso = c.iso.toLowerCase()
    if (!isoOf.has(c.c)) isoOf.set(c.c, iso)
    if (c.ioc && !iocToIso.has(c.ioc)) iocToIso.set(c.ioc, iso)
    if (c.label && !labelOf.has(iso)) labelOf.set(iso, c.label)
  }
  /** Nom français d'un pays : celui des Drapeaux (« Chine »), sinon le libellé Wikidata. */
  const frName = (iso: string) => teamCountry(iso)?.name ?? labelOf.get(iso) ?? iso.toUpperCase()

  const players = await sparql(`
    SELECT ?item ?en ?fr ?itf ?sex ?img ?links ?frArticle ?enArticle ?placeFr ?placeEn
      (GROUP_CONCAT(DISTINCT ?bc; separator="|") AS ?born)
      (GROUP_CONCAT(DISTINCT ?sport; separator="|") AS ?sports)
      (GROUP_CONCAT(DISTINCT ?cit; separator="|") AS ?cits)
    WHERE {
      ?item wdt:P106 wd:Q13382519 ; wdt:P18 ?img ; wdt:P569 ?dob ; wikibase:sitelinks ?links .
      FILTER(YEAR(?dob) >= 1955)
      OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
      OPTIONAL { ?item rdfs:label ?fr FILTER(LANG(?fr) = "fr") }
      OPTIONAL { ?item wdt:P1364 ?itf }
      OPTIONAL { ?item wdt:P21 ?sex }
      OPTIONAL { ?item wdt:P19 ?place .
        OPTIONAL { ?place wdt:P17 ?bc }
        OPTIONAL { ?place rdfs:label ?placeFr FILTER(LANG(?placeFr) = "fr") }
        OPTIONAL { ?place rdfs:label ?placeEn FILTER(LANG(?placeEn) = "en") } }
      OPTIONAL { ?item wdt:P1532 ?sport }
      OPTIONAL { ?item wdt:P27 ?cit }
      OPTIONAL { ?frArticle schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
      OPTIONAL { ?enArticle schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> }
    } GROUP BY ?item ?en ?fr ?itf ?sex ?img ?links ?frArticle ?enArticle ?placeFr ?placeEn`, { cacheKey: 'pongistes' })

  // Une ligne par joueur (les libellés en double d'un lieu de naissance donnent plusieurs lignes).
  const byQid = new Map<string, Record<string, string>>()
  for (const r of players) if (!byQid.has(r.item)) byQid.set(r.item, r)
  const all = [...byQid.values()]
  const byItf = new Map(all.filter((r) => r.itf).map((r) => [r.itf, r]))
  const byName = new Map<string, Record<string, string>[]>()
  for (const r of all) {
    for (const k of new Set([r.en, r.fr].filter(Boolean).flatMap(nameKeys))) byName.set(k, [...(byName.get(k) ?? []), r])
  }
  const findByName = (name: string) => {
    for (const k of nameKeys(name)) {
      const hits = [...new Set(byName.get(k) ?? [])]
      if (hits.length === 1) return hits[0]
      if (hits.length > 1) return null // homonymes : on ne devine pas
    }
    return null
  }
  const bornIso = (r: Record<string, string>) => qids(r.born).map((q) => isoOf.get(q)).find(Boolean)
  // Hong Kong d'avant 1997 : Wikidata le rattache au Royaume-Uni ; pour un joueur de Hong Kong, c'est Hong Kong.
  const bornCode = (r: Record<string, string>, team: string) => {
    const b = bornIso(r)
    return team === 'hk' && b === 'gb' ? 'hk' : b
  }

  const files = new Map<string, string>()
  const pick = new Map<string, { r: Record<string, string>; countryCode: string; rank?: number; sex?: 'F' | 'M'; decoy?: true }>()
  const add = (r: Record<string, string>, countryCode: string, why: string, extra: { rank?: number; sex?: 'F' | 'M'; decoy?: true } = {}) => {
    if (pick.has(r.item)) return
    if (!r.frArticle && !r.enArticle) { log(`  pongiste sans article Wikipédia : ${r.en ?? r.item}`); return }
    pick.set(r.item, { r, countryCode, ...extra })
    files.set(r.item, fileOf(r.img))
    log(`  + ${r.fr ?? r.en} → ${frName(countryCode)} (né·e en ${frName(bornIso(r) ?? '?')}, ${why})`)
  }

  // Le top 100 mondial actuel seulement (classement ITTF de la semaine).
  const local = new Map(PONGISTES_LOCAL.map(([n, c]) => [nameKeys(n)[0], c]))
  let unmatched = 0
  for (const [sub, sex] of [['MS', 'M'], ['WS', 'F']] as const) {
    for (const x of await ittfTop(sub)) {
      const iso = iocToIso.get(x.CountryCode)
      const r = byItf.get(x.IttfId) ?? findByName(x.PlayerName)
      if (Number(x.CurrentRank) > PONGISTES_TOP) continue
      if (!r) { unmatched++; log(`  sans photo (ou sans fiche Wikidata) : n° ${x.CurrentRank} ${sex === 'F' ? 'F' : 'H'} ${x.PlayerName} (${x.CountryCode})`); continue }
      if (!iso) continue
      // Leurres : les meilleurs joueurs d'Asie de l'Est qui jouent pour un pays d'Asie de l'Est (souvent le leur).
      if (EAST_ASIA_TEAMS.has(iso)) {
        if (!bornIso(r)) log(`  leurre sans lieu de naissance sur Wikidata : n° ${x.CurrentRank} ${x.PlayerName} (${x.CountryCode})`)
        else add(r, iso, `leurre, n° ${x.CurrentRank} mondial`, { rank: Number(x.CurrentRank), sex, decoy: true })
        continue
      }
      const born = bornIso(r)
      const isLocal = local.get(nameKeys(r.en ?? '')[0]) === iso || local.get(nameKeys(x.PlayerName)[0]) === iso
      if ((born && EAST_ASIA_TEAMS.has(born)) || (isLocal && born === iso)) add(r, iso, `n° ${x.CurrentRank} mondial`, { rank: Number(x.CurrentRank), sex })
    }
  }
  log(`  classement ITTF : ${unmatched} joueurs sans photo ni fiche Wikidata`)

  const thumbs = await thumbUrls([...files.values()])
  const out: RefPongiste[] = []
  for (const [qid, { r, countryCode, rank, sex, decoy }] of pick) {
    const image = thumbs.get(files.get(qid)!)
    if (!image) { log(`  pongiste sans miniature : ${r.en ?? qid}`); continue }
    const s = sex ?? (r.sex === 'Q6581072' ? 'F' : r.sex === 'Q6581097' ? 'M' : undefined)
    if (!s) { log(`  pongiste sans sexe renseigné : ${r.en ?? qid}`); continue }
    const place = r.placeFr ?? r.placeEn
    out.push({
      id: qid, name: stripParen(r.fr ?? r.en), sex: s, countryCode, bornIn: frName(bornCode(r, countryCode)!),
      ...(place ? { birthPlace: stripParen(place) } : {}), ...(rank ? { rank } : {}),
      fame: Number(r.links), source: r.frArticle ?? r.enArticle, image, ...(decoy ? { decoy } : {}),
    })
  }
  return out.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || b.fame - a.fame)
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
    ['pongistes', buildPongistes],
  ]
  // `francais` : complète people.json existant (Français vivants, décès, nationalité) sans re-télécharger le reste.
  if (only === 'francais') {
    const current = JSON.parse(readFileSync(join(OUT, 'people.json'), 'utf8')) as RefPerson[]
    if (!write('people', await markPeople(await addFrench(current)))) process.exitCode = 1
    return
  }
  let ok = true
  for (const [k, run] of steps) {
    if (only && only !== k) continue
    ok = write(k, await run()) && ok
  }
  if (!ok) { console.error('[référence] Au moins un jeu de données est sous son minimum.'); process.exitCode = 1 }
}

void main()
