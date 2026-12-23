/**
 * Roue des jokers : cases, textes et réglages, tous modifiables par l'organisateur (Atelier → La roue des jokers).
 * Une partie garde la configuration prise au moment où la roue s'affiche (`GameState.wheelConfig`) ; absente : celle d'origine.
 */
export type WheelTone = 'bonus' | 'neutral' | 'malus'
/** Effet qui attend son jeu : points doublés au prochain jeu, une vie de plus ou de moins au prochain duel. */
export const WHEEL_KEEPS = ['double', 'vie', 'vie-perdue'] as const
export type WheelKeep = (typeof WHEEL_KEEPS)[number]
export const KEEP_TEXT: Record<WheelKeep, { what: string; when: string }> = {
  double: { what: 'Points doublés', when: 'au prochain jeu' },
  vie: { what: 'Une vie de plus', when: 'au prochain duel' },
  'vie-perdue': { what: 'Une vie de moins', when: 'au prochain duel' },
}
export type WheelEffect =
  | { kind: 'points'; points: number }
  | { kind: 'steal'; points: number }
  | { kind: 'respin' }
  /** Pas de points tout de suite. `keep` : bonus gardé pour plus tard (null : rien ; absent : selon la case d'origine, voir `keepOf`). */
  | { kind: 'note'; keep?: WheelKeep | null }

/** Une case telle que l'organisateur la règle. Présente `count` fois sur la roue, elle sort d'autant plus souvent. */
export interface WheelCase {
  /** Sert aussi à nommer son image et son son : ne change jamais. */
  id: string
  label: string
  emoji: string
  /** Ce qui se passe, dit en une phrase quand la case sort (et dans la liste si la roue n'est pas secrète). */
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
  { key: 'show', where: 'tv', label: 'Quand tu la présentes, avant la première question', value: 'Elle vous attend avant chaque jeu…' },
  { key: 'idleLocked', where: 'tv', label: 'En attendant, quand les téléphones sont bloqués', value: 'prête à tourner…' },
  { key: 'culprit', where: 'tv', label: 'Entre la photo et le nom de celui qui l’a lancée (aussi sur les téléphones)', value: '' },
  { key: 'spinning', where: 'tv', label: 'Pendant que la roue tourne', value: 'La roue tourne…' },
  { key: 'call', where: 'phone', label: 'Bouton pour faire venir la roue', value: '🎡 Invoquer la roue', required: true },
  { key: 'dilemma', where: 'phone', label: 'Au-dessus de l’image du dilemme', value: 'LE GRAND DILEMME' },
  { key: 'spin', where: 'phone', label: 'Bouton rouge de gauche', value: 'Lancer la roue', required: true },
  { key: 'close', where: 'phone', label: 'Bouton rouge de droite', value: 'Ranger la roue', required: true },
  { key: 'showPhone', where: 'phone', label: 'Pendant que tu la présentes', value: '🎡 Voici la roue… regardez la télé !' },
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
  /** La liste ne dit pas ce que fait chaque case : on le découvre quand elle sort. */
  secret: boolean
  texts: WheelTexts
  cases: WheelCase[]
}

export const DEFAULT_WHEEL: WheelConfig = {
  title: 'ROUE DES JOKERS',
  spins: 3,
  seconds: 7,
  removeDrawn: true,
  oneEach: true,
  secret: true,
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

/** Ces trois cases existaient avant que l'appli sache garder un bonus : une roue déjà enregistrée en profite sans y toucher. */
const FIRST_KEEPS: Record<string, WheelKeep> = { double: 'double', bouclier: 'vie', coeur: 'vie-perdue' }
/** Bonus gardé par une case (`id` : identifiant de la case, pas de la part), sinon null. */
export const keepOf = (id: string, e: WheelEffect): WheelKeep | null =>
  e.kind !== 'note' ? null : e.keep !== undefined ? e.keep : (FIRST_KEEPS[id] ?? null)

/** Rayon utile du disque (100 au bord), moyeu (le trophée) et air laissé entre une image et les bords de sa case. */
const DISK = { edge: 97.5, hub: 27, gap: 1.8 }
/**
 * Cadre d'une image dans sa case, parmi `n` : aussi grand que possible sans jamais toucher la case voisine, le bord ni le moyeu.
 * `ratio` : largeur sur hauteur d'un cadre entier ; null : en rond. `top` : distance du centre au haut du cadre.
 */
export function diskFrame(ratio: number | null, n: number): { w: number; h: number; top: number } {
  const half = Math.PI / Math.max(n, 2)
  const sin = Math.sin(half)
  if (ratio === null) {
    const r = Math.min(33, (DISK.edge * sin - DISK.gap) / (1 + sin))
    return { w: 2 * r, h: 2 * r, top: DISK.edge }
  }
  const topOf = (w: number) => Math.sqrt(DISK.edge ** 2 - (w / 2) ** 2)
  // Coins du bas : écartés des deux bords de la case (elle se resserre vers le centre) et du moyeu.
  const fits = (w: number) => topOf(w) - w / ratio >= Math.max(DISK.hub, ((w / 2) * Math.cos(half) + DISK.gap) / sin)
  let low = 0
  let high = 80
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  // Arrondi : mêmes valeurs au serveur et au navigateur.
  const w = Math.floor(low * 100) / 100
  return { w, h: w / ratio, top: topOf(w) }
}

/**
 * Couleurs du disque (or, vert émeraude, ivoire, noir), en deux nuances proches pour distinguer deux voisines.
 * Les pouvoirs ne sont plus rouges : en soirée, on prenait une case rouge pour un malus.
 */
const WHEEL_COLORS: Record<WheelTone | 'power' | 'singe', [string, string]> = {
  bonus: ['#C99A3B', '#BA8A2E'],
  neutral: ['#F4E6CC', '#EADABB'],
  malus: ['#14060A', '#1F0D12'],
  power: ['#2FA36F', '#238C5C'],
  singe: ['#FFE08A', '#FFE08A'],
}

/**
 * Couleur d'une case sur le disque : celle choisie dans l'Atelier ; sinon or pour les points gagnés, vert émeraude pour les pouvoirs
 * (bonus sans points directs : double, vol, bouclier), or clair pour le Singe d'Or, ivoire pour le neutre, noir pour les malus.
 */
export function wheelColor(c: Pick<WheelCase, 'id' | 'tone' | 'effect' | 'color'>, shade = 0): string {
  if (c.color) return c.color
  const family = c.id === 'singe' ? 'singe' : c.tone === 'bonus' && c.effect.kind !== 'points' ? 'power' : c.tone
  return WHEEL_COLORS[family][shade % 2]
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
 * Un joueur peut-il faire venir la roue pour son équipe ? Seulement sur l'écran d'annonce d'un jeu (jamais par-dessus une réponse,
 * les scores ou un tableau), une fois la première question passée, avec des tours restants, et si l'animateur ne l'a pas bloquée.
 */
export function canCallWheel(i: {
  phase: string
  wheel: unknown
  /** La première question est passée à l'écran : avant, l'animateur présente la roue. */
  ready: boolean
  locked: boolean
  used: number
  /** Tours accordés à chaque équipe. */
  spins: number
  current: { kind: string; intro?: { board?: unknown } | null } | null
}): boolean {
  return i.phase === 'playing' && i.ready && !i.wheel && !i.locked && i.used < i.spins && i.current?.kind === 'intro' && !i.current.intro?.board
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
 * si la configuration le veut ; toutes tirées, on remet tout. Une case qui fait relancer ne quitte jamais la roue.
 */
export function wheelPool(config: Pick<WheelConfig, 'cases' | 'removeDrawn'>, drawn: readonly string[] = []): { pool: number[]; drawn: string[] } {
  const segments = wheelSegments(config)
  const all = segments.map((_, i) => i)
  const respins = (i: number) => segments[i].effect.kind === 'respin'
  const pool = all.filter((i) => respins(i) || !(config.removeDrawn && drawn.includes(segments[i].id)))
  // Que des relances : elle tournerait sans fin.
  return pool.some((i) => !respins(i)) ? { pool, drawn: [...drawn] } : { pool: all, drawn: [] }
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
