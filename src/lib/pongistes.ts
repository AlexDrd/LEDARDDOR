import { COUNTRIES, type Country } from './countries'
import { normalizeAnswer } from './matching'

/**
 * Pays pour lesquels on joue au ping (Le jeu du raciste) : la liste des Drapeaux, plus les associations ITTF
 * qui n'y figurent pas (nations britanniques, territoires). Code = ISO 3166-1 alpha-2 en minuscules, ou `gb-eng`…
 */
const EXTRA: readonly Country[] = [
  { code: 'gb-eng', name: 'Angleterre', aliases: ['Royaume-Uni', 'Grande-Bretagne', 'UK'] },
  { code: 'gb-wls', name: 'Pays de Galles', aliases: ['Galles', 'Royaume-Uni', 'Grande-Bretagne', 'UK'] },
  { code: 'gb-sct', name: 'Écosse', aliases: ['Ecosse', 'Royaume-Uni', 'Grande-Bretagne', 'UK'] },
  { code: 'pr', name: 'Porto Rico', aliases: ['Puerto Rico'] },
  { code: 'hk', name: 'Hong Kong', aliases: ['Hongkong'] },
  { code: 'mo', name: 'Macao', aliases: ['Macau'] },
]

export const TEAM_COUNTRIES: readonly Country[] = [...COUNTRIES, ...EXTRA]
export const TEAM_COUNTRY_CODE = /^([a-z]{2}|gb-(eng|wls|sct))$/

/** Pays de jeu d'après son code (`de`, `gb-eng`…) ; null s'il est inconnu. */
export function teamCountry(code: string): Country | null {
  return TEAM_COUNTRIES.find((c) => c.code === code) ?? null
}

/** Code du pays de jeu d'après son nom tel qu'enregistré (« Allemagne », « Angleterre »…) ; null s'il est inconnu. */
export function teamCountryCode(name: string): string | null {
  const n = normalizeAnswer(name)
  if (n === '') return null
  return (TEAM_COUNTRIES.find((c) => normalizeAnswer(c.name) === n) ?? TEAM_COUNTRIES.find((c) => c.aliases.some((a) => normalizeAnswer(a) === n)))?.code ?? null
}

/** Petit drapeau (vignette distante) d'un pays de jeu, pour l'écran ; null s'il est inconnu. */
export function smallFlagOf(name: string): string | null {
  const code = teamCountryCode(name)
  return code ? `https://flagcdn.com/w160/${code}.png` : null
}

/**
 * Associations ITTF d'Asie de l'Est et du Sud-Est : jouer pour elles quand on y est né n'a rien d'un piège
 * (le jeu ne garde que des pongistes nés là-bas, ou d'origine asiatique, qui jouent pour un autre pays).
 */
export const EAST_ASIA_TEAMS: ReadonlySet<string> = new Set(['cn', 'tw', 'hk', 'mo', 'jp', 'kr', 'kp', 'sg', 'vn', 'th', 'my', 'ph', 'id', 'mn', 'kh', 'la', 'mm'])
