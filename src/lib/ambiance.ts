import { normalizeAnswer } from './matching'
import { WHEEL_SEGMENTS, type WheelSegment } from './wheel'

/**
 * Ambiance de la soirée : sons et image que l'organisateur peut remplacer (Atelier → Sons et singe).
 * Chaque emplacement est un fichier à chemin fixe du bucket public `media` ; absent, la télé joue la version d'origine.
 */
export const SOUND_SLOTS = ['perdu', 'relance', 'rappel', 'ascenseur'] as const
export type SoundSlot = (typeof SOUND_SLOTS)[number]
/** `choc` : mauvaise réponse ; `singe` : moyeu de la roue (et mauvaise réponse tant que `choc` est vide) ; `dilemme` : visage qui hésite entre lancer et ranger la roue (téléphones). */
export type ImageSlot = 'choc' | 'singe' | 'dilemme' | `roue-${string}` | ReactionSlot
export type AmbianceSlot = SoundSlot | ImageSlot

/** Réactions des joueurs : trois de base (emoji tant qu'aucune image n'est mise), trois libres qui n'existent qu'avec une image. */
export const REACTION_SLOTS = ['reaction-rire', 'reaction-tomate', 'reaction-bravo', 'reaction-4', 'reaction-5', 'reaction-6'] as const
export type ReactionSlot = (typeof REACTION_SLOTS)[number]
export const REACTIONS: { slot: ReactionSlot; label: string; emoji?: string }[] = [
  { slot: 'reaction-rire', label: 'Rire', emoji: '😂' },
  { slot: 'reaction-tomate', label: 'Tomate', emoji: '🍅' },
  { slot: 'reaction-bravo', label: 'Bravo', emoji: '👏' },
  { slot: 'reaction-4', label: 'Réaction 4' },
  { slot: 'reaction-5', label: 'Réaction 5' },
  { slot: 'reaction-6', label: 'Réaction 6' },
]
/** Entre deux réactions d'un même téléphone. */
export const REACTION_GAP_MS = 600

/** Ce que l'animateur peut couper depuis la télécommande (absent : en marche). */
export const AMBIANCE_SWITCHES = ['jingles', 'ascenseur', 'reactions'] as const
export type AmbianceSwitch = (typeof AMBIANCE_SWITCHES)[number]
export type AmbianceSwitches = Partial<Record<AmbianceSwitch, boolean>>
export const ambianceOn = (s: AmbianceSwitches | undefined, key: AmbianceSwitch): boolean => s?.[key] !== false

/** Personne n'a répondu depuis ce temps : musique d'ascenseur. */
export const ELEVATOR_WAIT_MS = 20000

/** Cases de la roue à illustrer : une seule par libellé (les deux « Ortolan » partagent la même image). */
export const WHEEL_PICTURES: { slot: ImageSlot; segment: WheelSegment }[] = WHEEL_SEGMENTS
  .filter((s, i) => WHEEL_SEGMENTS.findIndex((x) => x.label === s.label) === i)
  .map((segment) => ({ slot: `roue-${segment.id}` as const, segment }))
export const wheelSlot = (s: WheelSegment): ImageSlot => WHEEL_PICTURES.find((p) => p.segment.label === s.label)?.slot ?? `roue-${s.id}`

export const AMBIANCE_SLOTS: readonly AmbianceSlot[] = [...SOUND_SLOTS, 'choc', 'singe', 'dilemme', ...REACTION_SLOTS, ...WHEEL_PICTURES.map((p) => p.slot)]
/** Emplacements remplacés par l'organisateur, avec leur date (elle change l'adresse : jamais d'ancienne version en cache). */
export type AmbianceVersions = Partial<Record<AmbianceSlot, number>>

export const ambiancePath = (slot: AmbianceSlot) => `ambiance/${slot}`
export const isSoundSlot = (slot: AmbianceSlot): slot is SoundSlot => (SOUND_SLOTS as readonly string[]).includes(slot)
export function parseSlot(v: unknown): AmbianceSlot | null {
  return AMBIANCE_SLOTS.find((s) => s === v) ?? null
}

/** Durée maximale d'un son gardé (la musique d'attente tourne en boucle : plus longue). */
export const maxSoundSeconds = (slot: SoundSlot) => (slot === 'ascenseur' ? 40 : 15)

/** Deux cornes de bateau ne se suivent pas à moins de 3 s (double appui). */
export const HORN_GAP_MS = 3000
/** Au-delà, un effet est trop vieux pour être joué (télé rechargée). */
export const FX_FRESH_MS = 6000

/** Le singe gêné sort pour une mauvaise réponse sur deux, et jamais plus d'une fois toutes les 12 s. */
export const WRONG_CHANCE = 0.5
export const WRONG_GAP_MS = 12000
const WRONG_MAX_CHARS = 40

/** Nombre de lettres à changer pour passer de `a` à `b`. */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = row
  }
  return prev[b.length]
}

const sorted = (s: string) => s.split(' ').sort().join(' ')

/** Presque la bonne réponse (une ou deux lettres de travers, mots inversés) : la montrer la donnerait aux autres équipes. */
export function givesAway(text: string, accepted: string[]): boolean {
  const t = normalizeAnswer(text)
  return accepted.some((x) => {
    const a = normalizeAnswer(x)
    if (a === '') return false
    const allowed = Math.min(2, Math.floor(a.length / 4))
    return editDistance(t, a) <= allowed || editDistance(sorted(t), sorted(a)) <= allowed
  })
}

/** Texte à montrer avec le singe gêné, ou null (pas cette fois). `draw` : tirage entre 0 et 1. */
export function wrongFxText(i: { text: string; accepted: string[]; draw: number; lastAt?: number; now: number }): string | null {
  if (i.draw >= WRONG_CHANCE) return null
  if (i.lastAt !== undefined && i.now - i.lastAt < WRONG_GAP_MS) return null
  const text = i.text.replace(/\s+/g, ' ').trim()
  if (normalizeAnswer(text) === '' || givesAway(text, i.accepted)) return null
  return text.length > WRONG_MAX_CHARS ? `${text.slice(0, WRONG_MAX_CHARS - 1).trimEnd()}…` : text
}
