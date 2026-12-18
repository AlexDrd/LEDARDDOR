/**
 * Roue des jokers : cases, textes et réglages, tous modifiables par l'organisateur (Atelier → La roue des jokers).
 * Une partie garde la configuration prise au moment où la roue s'affiche (`GameState.wheelConfig`) ; absente : celle d'origine.
 */
export type WheelTone = 'bonus' | 'neutral' | 'malus'
export type WheelEffect =
  | { kind: 'points'; points: number }
  | { kind: 'steal'; points: number }
  | { kind: 'respin' }
  | { kind: 'note' }

/** Une case telle que l'organisateur la règle. Présente `count` fois sur la roue, elle sort d'autant plus souvent. */
export interface WheelCase {
  /** Sert aussi à nommer son image et son son : ne change jamais. */
  id: string
  label: string
  emoji: string
  /** Ce qui se passe, dit en une phrase sur la télé. */
  detail: string
  tone: WheelTone
  effect: WheelEffect
  count: number
  /** Couleur de la case sur le disque ; absente : choisie selon le genre. */
  color?: string
}

/** Textes de la roue. Un texte vide n'est pas affiché (sauf les boutons, toujours remplis). */
export const WHEEL_TEXT_FIELDS = [
  { key: 'calledBy', where: 'tv', label: 'Avant le nom de celui qui l’a invoquée', value: 'Invoquée par' },
  { key: 'idle', where: 'tv', label: 'En attendant qu’une équipe la lance', value: 'à vos téléphones !' },
  { key: 'idleLocked', where: 'tv', label: 'En attendant, quand les téléphones sont bloqués', value: 'prête à tourner…' },
  { key: 'culprit', where: 'tv', label: 'Entre la photo et le nom de celui qui l’a lancée (aussi sur les téléphones)', value: '' },
  { key: 'spinning', where: 'tv', label: 'Pendant que la roue tourne', value: 'La roue tourne…' },
  { key: 'drawn', where: 'tv', label: 'À côté d’une case déjà sortie', value: 'déjà tirée' },
  { key: 'call', where: 'phone', label: 'Bouton pour faire venir la roue', value: '🎡 Invoquer la roue', required: true },
  { key: 'dilemma', where: 'phone', label: 'Au-dessus de l’image du dilemme', value: 'LE GRAND DILEMME' },
  { key: 'spin', where: 'phone', label: 'Bouton rouge de gauche', value: 'Lancer la roue', required: true },
  { key: 'close', where: 'phone', label: 'Bouton rouge de droite', value: 'Ranger la roue', required: true },
  { key: 'others', where: 'phone', label: 'Chez les autres, après le nom de l’équipe', value: 'va lancer la roue…' },
  { key: 'wait', where: 'phone', label: 'À celui qui l’a déjà lancée, avant les noms des suivants', value: 'Tu l’as déjà lancée. Au tour de' },
  { key: 'watch', where: 'phone', label: 'Pendant que la roue tourne', value: 'La roue tourne… regardez la télé !' },
  { key: 'locked', where: 'phone', label: 'Roue bloquée par l’animateur', value: '🔒 L’animateur garde la main sur la roue.' },
] as const satisfies readonly { key: string; where: 'tv' | 'phone'; label: string; value: string; required?: true }[]
export type WheelTextKey = (typeof WHEEL_TEXT_FIELDS)[number]['key']
export type WheelTexts = Record<WheelTextKey, string>

export interface WheelConfig {
  title: string
  /** Tours par équipe et par partie (indicatif : l'animateur peut en accorder d'autres). */
  spins: number
  /** Durée de la rotation sur la télé. */
  seconds: number
  /** Une case sortie quitte la roue pour le reste de la partie. */
  removeDrawn: boolean
  /** Chacun son tour : qui a lancé la roue attend que toute son équipe l'ait lancée. */
  oneEach: boolean
  texts: WheelTexts
  cases: WheelCase[]
}

export const DEFAULT_WHEEL: WheelConfig = {
  title: 'ROUE DES JOKERS',
  spins: 3,
  seconds: 7,
  removeDrawn: true,
  oneEach: true,
  texts: Object.fromEntries(WHEEL_TEXT_FIELDS.map((f) => [f.key, f.value])) as WheelTexts,
  cases: [
    { id: 'plus1', label: '1 Ortolan dans le gosier', emoji: '🐦', detail: '+1 point !', tone: 'bonus', effect: { kind: 'points', points: 1 }, count: 2 },
    { id: 'rien', label: 'Rien du tout', emoji: '😶', detail: 'Il ne se passe… rien.', tone: 'neutral', effect: { kind: 'note' }, count: 1 },
    { id: 'double', label: 'Double', emoji: '✨', detail: 'Prochain jeu : points doublés.', tone: 'bonus', effect: { kind: 'note' }, count: 1 },
    { id: 'moins1', label: '−1 point', emoji: '💀', detail: 'Aïe : un point en moins.', tone: 'malus', effect: { kind: 'points', points: -1 }, count: 1 },
    { id: 'plus2', label: 'Ok let’s gooooo !', emoji: '💰', detail: '+2 points !', tone: 'bonus', effect: { kind: 'points', points: 2 }, count: 1 },
    { id: 'coeur', label: 'Cœur brisé', emoji: '💔', detail: 'Une vie de moins au duel.', tone: 'malus', effect: { kind: 'note' }, count: 1 },
    { id: 'singe', label: 'Le Singe d’Or', emoji: '🐒', detail: 'Un sachet de bonbons !', tone: 'bonus', effect: { kind: 'note' }, count: 1 },
    { id: 'relance', label: 'Allez, on s’accroche !', emoji: '💪', detail: 'On relance !', tone: 'neutral', effect: { kind: 'respin' }, count: 1 },
    { id: 'moins3', label: '−3 points', emoji: '😱', detail: 'La douche froide !', tone: 'malus', effect: { kind: 'points', points: -3 }, count: 1 },
    { id: 'vol', label: 'Vol', emoji: '🦹', detail: 'Prend 1 point à l’équipe en tête.', tone: 'bonus', effect: { kind: 'steal', points: 1 }, count: 1 },
    { id: 'bouclier', label: 'Bouclier', emoji: '🛡️', detail: 'Une vie de plus au duel.', tone: 'bonus', effect: { kind: 'note' }, count: 1 },
  ],
}

/** Une part du disque : `id` unique (« plus1 », « plus1#2 »…), `case` = la case réglée dans l'Atelier. */
export interface WheelSegment extends Omit<WheelCase, 'count'> { case: string }

/**
 * Parts du disque, dans l'ordre (sens horaire depuis le haut) : l'ordre des cases de l'Atelier,
 * les exemplaires d'une même case étant répartis tout autour.
 */
export function wheelSegments(config: Pick<WheelConfig, 'cases'>): WheelSegment[] {
  const n = config.cases.length
  return config.cases
    .flatMap(({ count, ...c }, i) => Array.from({ length: count }, (_, k) => ({
      at: (i + (k * n) / count) % n,
      segment: { ...c, case: c.id, id: k === 0 ? c.id : `${c.id}#${k + 1}` },
    })))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.segment)
}

export const wheelSpinMs = (config: Pick<WheelConfig, 'seconds'>): number => config.seconds * 1000

export function pickSegment(rand: () => number, count: number): number {
  return Math.min(count - 1, Math.floor(rand() * count))
}

/**
 * Angle final du disque (degrés, sens horaire) pour que la case `segment` s'arrête sous l'aiguille du haut.
 * Le décalage dans la case dépend du numéro de tirage : tous les écrans s'arrêtent au même endroit.
 */
export function landingAngle(segment: number, spin: number, count: number, turns = 6): number {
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
  segment: Pick<WheelCase, 'effect'>, teamId: string, teams: { id: string; score: number }[],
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
  /** Tours accordés à chaque équipe. */
  spins: number
  current: { kind: string; step: number; steps: number; roundOpen: boolean } | null
}): boolean {
  if (i.phase !== 'playing' || i.wheel || i.locked || i.used >= i.spins || !i.current) return false
  const c = i.current
  return c.kind !== 'question' || (c.step >= c.steps - 1 && !c.roundOpen)
}

/**
 * Chacun son tour : coéquipiers qui passent avant `id` (vide : il peut lancer la roue).
 * `launched` : joueurs qui l'ont déjà lancée. Quand toute l'équipe l'a fait, chacun redevient éligible.
 */
export function wheelWaitsFor(launched: readonly string[], id: string, members: readonly string[]): string[] {
  return launched.includes(id) ? members.filter((m) => !launched.includes(m)) : []
}
/** Note que `id` vient de lancer la roue ; s'il l'avait déjà fait, toute l'équipe y est passée et un nouveau tour commence. */
export function wheelAfterLaunch(launched: readonly string[], id: string, members: readonly string[]): string[] {
  return [...(launched.includes(id) ? launched.filter((x) => x !== id && !members.includes(x)) : launched), id]
}

/**
 * Cases de la prochaine roue, toujours dans le même ordre. `drawn` : parts déjà tirées (leur `id`), absentes du disque
 * si la configuration le veut ; toutes tirées, on remet tout. `except` : part qui vient de faire relancer.
 */
export function wheelPool(config: Pick<WheelConfig, 'cases' | 'removeDrawn'>, drawn: readonly string[] = [], except?: string): { pool: number[]; drawn: string[] } {
  const segments = wheelSegments(config)
  const all = segments.map((_, i) => i)
  const pool = all.filter((i) => segments[i].id !== except && !(config.removeDrawn && drawn.includes(segments[i].id)))
  return pool.length > 0 ? { pool, drawn: [...drawn] } : { pool: all, drawn: [] }
}

const TONE_ORDER: Record<WheelTone, number> = { bonus: 0, neutral: 1, malus: 2 }

/** Légende : une ligne par case, bonus d'abord. `count` : combien il en reste sur la roue (0 : déjà tirée, à rayer). */
export function wheelLegend(config: Pick<WheelConfig, 'cases'>, pool: readonly number[]): { segment: WheelSegment; count: number }[] {
  const segments = wheelSegments(config)
  return segments
    .filter((s) => s.id === s.case)
    .map((segment) => ({ segment, count: pool.filter((i) => segments[i]?.case === segment.case).length }))
    .sort((a, b) => TONE_ORDER[a.segment.tone] - TONE_ORDER[b.segment.tone])
}
