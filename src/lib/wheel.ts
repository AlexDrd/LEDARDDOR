/**
 * Roue des jokers : les cases, dans l'ordre du disque (sens horaire depuis le haut).
 * Chaque case a la même taille : une case présente deux fois sort deux fois plus souvent.
 * `image` (facultatif) : mème ou visage à la place de l'emoji, ajouté à l'affichage (Atelier → Sons et images).
 */
export type WheelTone = 'bonus' | 'neutral' | 'malus'
export type WheelEffect =
  | { kind: 'points'; points: number }
  | { kind: 'steal'; points: number }
  | { kind: 'respin' }
  | { kind: 'note' }

export interface WheelSegment {
  id: string
  label: string
  /** Libellé court écrit sur le disque, une ou deux lignes (le libellé complet s'affiche à l'arrêt). */
  short: string
  emoji: string
  image?: string
  /** Ce qui se passe, dit en une phrase sur la télé. */
  detail: string
  tone: WheelTone
  effect: WheelEffect
}

export const WHEEL_SEGMENTS: WheelSegment[] = [
  { id: 'plus1', label: '1 Ortolan dans le gosier', short: '1 Ortolan\ndans le gosier', emoji: '🐦', detail: '+1 point !', tone: 'bonus', effect: { kind: 'points', points: 1 } },
  { id: 'rien', label: 'Rien du tout', short: 'Rien', emoji: '😶', detail: 'Il ne se passe… rien.', tone: 'neutral', effect: { kind: 'note' } },
  { id: 'double', label: 'Double', short: 'Double', emoji: '✨', detail: 'Les points du prochain jeu comptent double.', tone: 'bonus', effect: { kind: 'note' } },
  { id: 'moins1', label: '−1 point', short: '−1 pt', emoji: '💀', detail: 'Aïe : un point en moins.', tone: 'malus', effect: { kind: 'points', points: -1 } },
  { id: 'plus2', label: '+2 points', short: '+2 pts', emoji: '💰', detail: 'Deux points tout de suite !', tone: 'bonus', effect: { kind: 'points', points: 2 } },
  { id: 'coeur', label: 'Cœur brisé', short: 'Cœur brisé', emoji: '💔', detail: 'Une vie de moins au prochain duel.', tone: 'malus', effect: { kind: 'note' } },
  { id: 'singe', label: 'Le Singe d’Or', short: 'Singe d’Or', emoji: '🐒', detail: 'Un sachet de bonbons pour l’équipe !', tone: 'bonus', effect: { kind: 'note' } },
  { id: 'relance', label: 'Allez, on s’accroche !', short: 'On s’accroche', emoji: '💪', detail: 'On relance la roue !', tone: 'neutral', effect: { kind: 'respin' } },
  { id: 'plus1b', label: '1 Ortolan dans le gosier', short: '1 Ortolan\ndans le gosier', emoji: '🐦', detail: '+1 point !', tone: 'bonus', effect: { kind: 'points', points: 1 } },
  { id: 'moins3', label: '−3 points', short: '−3 pts', emoji: '😱', detail: 'La douche froide : trois points en moins !', tone: 'malus', effect: { kind: 'points', points: -3 } },
  { id: 'vol', label: 'Vol', short: 'Vol', emoji: '🦹', detail: 'Prend 1 point à l’équipe en tête.', tone: 'bonus', effect: { kind: 'steal', points: 1 } },
  { id: 'bouclier', label: 'Bouclier', short: 'Bouclier', emoji: '🛡️', detail: 'Une vie de plus au prochain duel.', tone: 'bonus', effect: { kind: 'note' } },
]

/** Tours de roue par équipe et par partie (indicatif : l'animateur peut en accorder d'autres). */
export const WHEEL_SPINS_PER_TEAM = 3
/** Durée de la rotation sur la télé. */
export const WHEEL_SPIN_MS = 7000

export function pickSegment(rand: () => number = Math.random, count = WHEEL_SEGMENTS.length): number {
  return Math.min(count - 1, Math.floor(rand() * count))
}

/**
 * Angle final du disque (degrés, sens horaire) pour que la case `segment` s'arrête sous l'aiguille du haut.
 * Le décalage dans la case dépend du numéro de tirage : tous les écrans s'arrêtent au même endroit.
 */
export function landingAngle(segment: number, spin: number, count = WHEEL_SEGMENTS.length, turns = 6): number {
  const slice = 360 / count
  const jitter = ((((spin * 9301 + 49297) % 233280) / 233280) - 0.5) * slice * 0.7
  return turns * 360 + (360 - (segment + 0.5) * slice) - jitter
}

/** Ralentissement de la roue (rapide puis tout doux). */
export function wheelEase(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - x, 4)
}

/**
 * Points à écrire pour appliquer une case : `[]` si la case ne change pas le score.
 * Vol : l'équipe en tête parmi les autres (la première en cas d'égalité) perd ce que gagne l'équipe.
 */
export function wheelScoreChanges(
  segment: WheelSegment, teamId: string, teams: { id: string; score: number }[],
): { teamId: string; points: number }[] {
  const e = segment.effect
  if (e.kind === 'points') return [{ teamId, points: e.points }]
  if (e.kind !== 'steal') return []
  const victim = teams.filter((t) => t.id !== teamId).reduce<{ id: string; score: number } | null>((best, t) => (!best || t.score > best.score ? t : best), null)
  return victim ? [{ teamId, points: e.points }, { teamId: victim.id, points: -e.points }] : [{ teamId, points: e.points }]
}

/**
 * Un joueur peut-il faire venir la roue pour son équipe ? Seulement entre deux questions (annonce, titre, scores, ou
 * dernière étape d'une question terminée), avec des tours restants, et si l'animateur ne l'a pas bloquée.
 */
export function canCallWheel(i: {
  phase: string
  wheel: unknown
  locked: boolean
  used: number
  current: { kind: string; step: number; steps: number; roundOpen: boolean } | null
}): boolean {
  if (i.phase !== 'playing' || i.wheel || i.locked || i.used >= WHEEL_SPINS_PER_TEAM || !i.current) return false
  const c = i.current
  return c.kind !== 'question' || (c.step >= c.steps - 1 && !c.roundOpen)
}

/** Son joué quand la roue s'arrête sur la case (null : aucun). */
export function wheelSound(segment: WheelSegment): 'perdu' | 'relance' | null {
  if (segment.effect.kind === 'points' && segment.effect.points < 0) return 'perdu'
  return segment.effect.kind === 'respin' ? 'relance' : null
}

const TONE_ORDER: Record<WheelTone, number> = { bonus: 0, neutral: 1, malus: 2 }

/** Légende des cases encore sur la roue : une ligne par case différente (×2 si elle y est deux fois), bonus d'abord. */
export function wheelLegend(pool: number[]): { segment: WheelSegment; count: number }[] {
  const byLabel = new Map<string, { segment: WheelSegment; count: number }>()
  for (const i of pool) {
    const segment = WHEEL_SEGMENTS[i]
    if (!segment) continue
    const row = byLabel.get(segment.label)
    if (row) row.count++
    else byLabel.set(segment.label, { segment, count: 1 })
  }
  return [...byLabel.values()].sort((a, b) => TONE_ORDER[a.segment.tone] - TONE_ORDER[b.segment.tone])
}
