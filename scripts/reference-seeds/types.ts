import type { PeopleCategory } from '../../src/data/reference/types'

/** Poids adulte le plus élevé connu ; `wiki` = titre exact de l'article fr.wikipedia. */
export interface SeedAnimal { name: string; weightKg: number; wiki: string }
/** Taille d'un personnage fictif ; `wiki` = titre exact de l'article (en par défaut : le Wikipédia français n'a pas d'images non libres). */
export interface SeedFictional { name: string; heightM: number; work: string; wiki: string; lang?: 'fr' | 'en' }
/** Personnage très connu en France pour la Mémoire ; `wiki` = titre exact de l'article en.wikipedia. */
export interface SeedCharacter { name: string; category: Extract<PeopleCategory, 'manga' | 'jeu-video' | 'dessin-anime'>; wiki: string }
/** Personnalité politique récente (Wikidata expire sur les politiques nés après 1950) ; `wiki` = titre de l'article fr.wikipedia, `name` = nom affiché (titre par défaut). */
/** `fr` : de nationalité française ; `dead` : décédé (ces entrées n'ont pas de fiche Wikidata pour le dire). */
export interface SeedPolitician { wiki: string; name?: string; fr?: true; dead?: true }
import type { PriceTheme } from '../../src/data/reference/types'
/** Objet ou prestation du Juste Prix : prix indicatif moyen en France (2025), en euros ; `wiki` = article fr.wikipedia dont on prend l'image. */
export interface SeedPrice { name: string; price: number; theme: PriceTheme; wiki: string }
import type { RecordKind, RecordSet } from '../../src/data/reference/types'
/** Record chiffré ; `wiki` = article fr.wikipedia (image et source), `en` = article anglais si le français n'a pas d'image. */
export interface SeedRecord { set: RecordSet; kind?: RecordKind; name: string; value: number; anecdote?: string; wiki: string; en?: string }
