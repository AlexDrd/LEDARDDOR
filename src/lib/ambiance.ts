import { normalizeAnswer } from './matching'
import type { WheelEffect } from './wheel'

/**
 * Ambiance de la soirée : sons et image que l'organisateur peut remplacer (Atelier → Sons et singe).
 * Chaque emplacement est un fichier à chemin fixe du bucket public `media` ; absent, la télé joue la version d'origine.
 */
export const SOUND_SLOTS = ['perdu', 'relance', 'rappel', 'ascenseur'] as const
/** `son-<case>` : son d'une case de la roue. */
export type SoundSlot = (typeof SOUND_SLOTS)[number] | `son-${string}`
/** `choc` : mauvaise réponse ; `singe` : case Singe d'Or de la roue (et mauvaise réponse tant que `choc` est vide) ; `dilemme` : visage qui hésite entre lancer et ranger la roue (téléphones) ; `coupable` : petite photo à côté du nom de celui qui l'a lancée ; `roue-<case>` : image d'une case en grand, quand elle sort ; `disque-<case>` : son image sur la roue. */
export type ImageSlot = 'choc' | 'singe' | 'dilemme' | 'coupable' | `roue-${string}` | `disque-${string}` | ReactionSlot
export type AmbianceSlot = SoundSlot | ImageSlot

export type ReactionSlot = `reaction-${string}`
/** Au plus : au-delà, les téléphones chargeraient trop d'images et les boutons ne tiendraient plus. */
const MAX_REACTIONS = 30
/** Réactions des joueurs : trois de base (emoji tant qu'aucune image n'est mise), les autres n'existent qu'avec une image (Atelier → Ajouter). */
export const REACTION_SLOTS: readonly ReactionSlot[] = [
  'reaction-rire', 'reaction-tomate', 'reaction-bravo',
  ...Array.from({ length: MAX_REACTIONS - 3 }, (_, i): ReactionSlot => `reaction-${i + 4}`),
]
export const REACTIONS: { slot: ReactionSlot; label: string; emoji?: string }[] = [
  { slot: 'reaction-rire', label: 'Rire', emoji: '😂' },
  { slot: 'reaction-tomate', label: 'Tomate', emoji: '🍅' },
  { slot: 'reaction-bravo', label: 'Bravo', emoji: '👏' },
  ...REACTION_SLOTS.slice(3).map((slot, i) => ({ slot, label: `Réaction ${i + 4}` })),
]
/** Emplacements libres encore vides, dans l'ordre (les trois de base ont déjà leur emoji). */
export const emptyReactions = (versions: AmbianceVersions): ReactionSlot[] =>
  REACTIONS.filter((r) => !r.emoji && versions[r.slot] === undefined).map((r) => r.slot)
/** Entre deux réactions d'un même téléphone. */
export const REACTION_GAP_MS = 600
/** Appuis groupés dans un envoi, au plus. */
export const REACTION_BURST = 6

/** Ce que l'animateur peut couper depuis la télécommande (absent : en marche). */
export const AMBIANCE_SWITCHES = ['jingles', 'ascenseur', 'reactions'] as const
export type AmbianceSwitch = (typeof AMBIANCE_SWITCHES)[number]
/** `volume` : tous les sons de la télé ; `ascenseurVolume` : la musique d'ascenseur, en plus du premier. En % (absents : 100). */
export type AmbianceSwitches = Partial<Record<AmbianceSwitch, boolean>> & { volume?: number; ascenseurVolume?: number }
export const ambianceOn = (s: AmbianceSwitches | undefined, key: AmbianceSwitch): boolean => s?.[key] !== false

/** Personne n'a répondu depuis ce temps : musique d'ascenseur. */
export const ELEVATOR_WAIT_MS = 20000
/** Volumes en % : de 0 (muet) à deux fois le volume normal (100), par pas de 10. */
export const MAX_VOLUME = 200
export const VOLUME_STEP = 10
export const elevatorVolume = (s: AmbianceSwitches | undefined): number => s?.ascenseurVolume ?? 100
export const soundVolume = (s: AmbianceSwitches | undefined): number => s?.volume ?? 100

/** Image et son d'une case de la roue (deux cases gardent leurs emplacements d'avant l'Atelier de la roue). */
export const wheelSlot = (caseId: string): ImageSlot => (caseId === 'singe' ? 'singe' : `roue-${caseId}`)
/** Image d'une case sur le disque et dans la liste. Une seule des deux images est mise : elle sert partout. */
export const wheelDiskSlot = (caseId: string): ImageSlot => `disque-${caseId}`
export const wheelSoundSlot = (caseId: string): SoundSlot => (caseId === 'relance' ? 'relance' : `son-${caseId}`)
/** Son joué sur une case qui n'a pas le sien (null : aucun). */
export const wheelDefaultSound = (effect: WheelEffect): 'perdu' | null => (effect.kind === 'points' && effect.points < 0 ? 'perdu' : null)

const FIXED_SLOTS: readonly AmbianceSlot[] = [...SOUND_SLOTS, 'choc', 'singe', 'dilemme', 'coupable', ...REACTION_SLOTS]
const CASE_SLOT = /^(?:roue|disque|son)-[a-z0-9][a-z0-9-]{0,23}$/
/** Emplacements remplacés par l'organisateur, avec leur date (elle change l'adresse : jamais d'ancienne version en cache). */
export type AmbianceVersions = Partial<Record<AmbianceSlot, number>>

export const ambiancePath = (slot: AmbianceSlot) => `ambiance/${slot}`
export const isSoundSlot = (slot: AmbianceSlot): slot is SoundSlot => slot.startsWith('son-') || (SOUND_SLOTS as readonly string[]).includes(slot)
export function parseSlot(v: unknown): AmbianceSlot | null {
  return FIXED_SLOTS.find((s) => s === v) ?? (typeof v === 'string' && CASE_SLOT.test(v) ? (v as AmbianceSlot) : null)
}

/** Durée maximale d'un son gardé (la musique d'attente tourne en boucle : plus longue). */
export const maxSoundSeconds = (slot: SoundSlot) => (slot === 'ascenseur' ? 40 : slot.startsWith('son-') ? 30 : 15)

/** Deux cornes de bateau ne se suivent pas à moins de 3 s (double appui). */
export const HORN_GAP_MS = 3000
/** Au-delà, un effet est trop vieux pour être joué (télé rechargée). */
export const FX_FRESH_MS = 6000

/** Le singe gêné sort pour une mauvaise réponse sur deux, et jamais plus d'une fois toutes les 12 s (sauf `wrongEverywhere` et `wrongGapMs` du jeu). */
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

/**
 * Texte à montrer avec le singe gêné, ou null (pas cette fois). `draw` : tirage entre 0 et 1.
 * `always` : il sort à chaque fois ; texte vide s'il n'y a rien à montrer sans donner la réponse.
 */
export function wrongFxText(i: { text: string; accepted: string[]; draw: number; lastAt?: number; now: number; gapMs?: number; always?: boolean }): string | null {
  if (!i.always && i.draw >= WRONG_CHANCE) return null
  if (!i.always && i.lastAt !== undefined && i.now - i.lastAt < (i.gapMs ?? WRONG_GAP_MS)) return null
  const text = i.text.replace(/\s+/g, ' ').trim()
  if (normalizeAnswer(text) === '' || givesAway(text, i.accepted)) return i.always ? '' : null
  return text.length > WRONG_MAX_CHARS ? `${text.slice(0, WRONG_MAX_CHARS - 1).trimEnd()}…` : text
}
