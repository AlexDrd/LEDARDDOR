import { z } from 'zod'

/** Catégories des personnes et personnages de la Mémoire (Duel Visages). */
export const PEOPLE_CATEGORIES = [
  'cinema', 'musique', 'sport', 'tele', 'politique', 'histoire', 'aventure', 'manga', 'jeu-video', 'dessin-anime', 'autre',
] as const
export type PeopleCategory = (typeof PEOPLE_CATEGORIES)[number]
export const PEOPLE_CATEGORY_LABELS: Record<PeopleCategory, string> = {
  cinema: 'Cinéma', musique: 'Musique', sport: 'Sport', tele: 'Télé et internet', politique: 'Politique', histoire: 'Histoire, sciences, arts', aventure: 'Explorateurs et aventuriers',
  manga: 'Manga', 'jeu-video': 'Jeux vidéo', 'dessin-anime': 'Dessins animés', autre: 'Autres',
}

/**
 * `dead` : décédé ; `fr` : de nationalité française (d'après Wikidata, ou la liste manuelle des politiques).
 * Absents = vivant / étranger ou inconnu (personnages dessinés).
 * `views` : visites quotidiennes moyennes de l'article du Wikipédia français (notoriété en France, au moment de la construction).
 */
export interface RefPerson { id: string; name: string; category: PeopleCategory; fame: number; image: string; dead?: true; fr?: true; views?: number }
export interface RefAnimal { id: string; name: string; weightKg: number; source: string; image: string }
/** `fame` = nombre de langues Wikipédia (les plus connus sortent plus souvent). */
export interface RefMonument { id: string; name: string; heightM: number; country: string; fame: number; source: string; image: string }
export interface RefFictional { id: string; name: string; heightM: number; work: string; source: string; image: string }
export interface RefWord { word: string; level: 1 | 2 | 3 | 4 | 5; def: string }

/** Thèmes du Juste Prix (le tirage les mélange). */
export const PRICE_THEMES = ['experience', 'service', 'maison', 'mode', 'loisir', 'tech', 'vehicule', 'animal', 'gastronomie', 'insolite', 'voyage', 'luxe'] as const
export type PriceTheme = (typeof PRICE_THEMES)[number]
/** Objet ou prestation du Juste Prix : prix indicatif moyen en France (2025), en euros entiers. */
export interface RefPrice { id: string; name: string; price: number; theme: PriceTheme; source: string; image: string }

/** Jeux de records et de chiffres pour les classements (une même unité par jeu). */
export const RECORD_SETS = ['vitesses', 'poids', 'hauteurs', 'profondeurs', 'longevite', 'pays-population', 'pays-superficie', 'montagnes', 'longueurs', 'nourriture'] as const
export type RecordSet = (typeof RECORD_SETS)[number]
/** Familles d'éléments : un classement « WTF » en mélange au moins trois. */
export const RECORD_KINDS = ['animal', 'vehicule', 'humain', 'objet', 'nature', 'fiction'] as const
export type RecordKind = (typeof RECORD_KINDS)[number]
/** Élément chiffré d'un jeu de records ; `anecdote` = détenteur, lieu, date ; `fame` = notoriété (1 par défaut). */
export interface RefRecord { id: string; set: RecordSet; kind?: RecordKind; name: string; value: number; anecdote?: string; fame?: number; source: string; image: string }

/**
 * Le jeu du raciste : pongiste d'origine asiatique qui joue pour un pays hors d'Asie de l'Est.
 * `countryCode` : pays pour lequel il ou elle joue (src/lib/pongistes) ; `bornIn` : pays de naissance, en français ;
 * `rank` : place au classement mondial ITTF au moment de la construction (absente pour un ancien pro) ;
 * `fame` = nombre de langues Wikipédia.
 */
/**
 * `decoy` : leurre, un joueur d'Asie de l'Est qui joue pour son pays (un Chinois pour la Chine) ; mêlé aux pièges
 * pour qu'on ne puisse pas répondre « pas la Chine » à coup sûr.
 */
export interface RefPongiste {
  id: string; name: string; sex: 'F' | 'M'; countryCode: string; bornIn: string; birthPlace?: string; rank?: number; fame: number; source: string; image: string
  decoy?: true
}

export interface RefDatasets {
  people: RefPerson[]
  animals: RefAnimal[]
  monuments: RefMonument[]
  fictional: RefFictional[]
  words: RefWord[]
  prices: RefPrice[]
  records: RefRecord[]
  pongistes: RefPongiste[]
}

/** QID Wikidata, ou `seed:<slug>` pour une entrée des listes manuelles sans QID. */
const id = z.string().regex(/^(Q\d+|seed:[a-z0-9-]+)$/)
const name = z.string().trim().min(1).max(80)
/** Images : miniature directe de Wikimedia, copiée dans le stockage au moment de la génération. */
const image = z.string().regex(/^https:\/\/(upload|thumb)\.wikimedia\.org\/[^?#\s]+$/)
const source = z.string().regex(/^https:\/\/[a-z]{2}\.wikipedia\.org\/wiki\/\S+$/)
const positive = z.number().positive().finite()

export const refSchemas = {
  people: z.array(z.object({ id, name, category: z.enum(PEOPLE_CATEGORIES), fame: z.number().int().min(0), image, dead: z.literal(true).optional(), fr: z.literal(true).optional(), views: z.number().int().min(0).optional() }).strict()),
  animals: z.array(z.object({ id, name, weightKg: positive, source, image }).strict()),
  monuments: z.array(z.object({ id, name, heightM: positive, country: z.string().trim().max(80), fame: z.number().int().min(0), source, image }).strict()),
  fictional: z.array(z.object({ id, name, heightM: positive, work: z.string().trim().min(1).max(80), source, image }).strict()),
  words: z.array(z.object({
    word: z.string().trim().min(1).max(60),
    level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    def: z.string().trim().max(200),
  }).strict()),
  prices: z.array(z.object({ id, name, price: z.number().int().min(1).max(10_000_000), theme: z.enum(PRICE_THEMES), source, image }).strict()),
  records: z.array(z.object({
    id, set: z.enum(RECORD_SETS), kind: z.enum(RECORD_KINDS).optional(), name, value: positive, anecdote: z.string().trim().min(1).max(120).optional(),
    fame: z.number().int().min(0).optional(), source, image,
  }).strict()),
  pongistes: z.array(z.object({
    id, name, sex: z.enum(['F', 'M']), countryCode: z.string().regex(/^([a-z]{2}|gb-(eng|wls|sct))$/),
    bornIn: z.string().trim().min(1).max(80), birthPlace: z.string().trim().min(1).max(80).optional(),
    rank: z.number().int().min(1).max(200).optional(), fame: z.number().int().min(0), source, image,
    decoy: z.literal(true).optional(),
  }).strict()),
} satisfies { [K in keyof RefDatasets]: z.ZodType<RefDatasets[K]> }

export const MIN_COUNTS: Record<keyof RefDatasets, number> = { people: 3000, animals: 300, monuments: 300, fictional: 200, words: 600, prices: 500, records: 300, pongistes: 25 }
