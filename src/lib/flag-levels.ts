/**
 * Difficulté des drapeaux, du plus connu au moins connu : Europe, Amériques, Asie, Afrique, puis les petits États insulaires.
 * Les grandes îles (Japon, Royaume-Uni, Cuba, Madagascar…) restent sur leur continent ;
 * l'Australie et la Nouvelle-Zélande, drapeaux familiers, vont avec les Amériques.
 */
export type FlagLevel = 1 | 2 | 3 | 4 | 5

export const FLAG_LEVELS: readonly { level: FlagLevel; label: string }[] = [
  { level: 1, label: 'Europe' },
  { level: 2, label: 'Amériques' },
  { level: 3, label: 'Asie' },
  { level: 4, label: 'Afrique' },
  { level: 5, label: 'Îles du monde' },
]

const CODES: Record<FlagLevel, string> = {
  1: 'al de ad at by be ba bg cy hr dk es ee fi fr gr hu ie is it lv li lt lu mk mt md mc me no nl pl pt cz ro gb ru sm rs sk si se ch ua va xk',
  2: 'ar bz bo br ca cl co cr cu ec us gt gy ht hn mx ni pa py pe do sv sr uy ve au nz',
  3: 'af sa am az bh bd bt mm bn kh cn kp kr ae ge in id iq ir il jp jo kz kg kw la lb my mn np om uz pk ph qa sg lk sy tj th tl tm tr vn ye ps tw',
  4: 'za dz ao bj bw bf bi cm cf cg cd ci dj eg er sz et ga gm gh gn gq gw ke ls lr ly mg mw ml ma mr mz na ne ng ug rw sn sl so sd ss tz td tg tn zm zw',
  // Océanie (hors Australie, Nouvelle-Zélande), petites Antilles et Jamaïque, Bahamas, îles d'Afrique et Maldives.
  5: 'fj ki mh fm nr pw pg sb ws to tv vu ag bs bb dm gd jm kn lc vc tt cv km mu sc st mv',
}

const BY_CODE = new Map<string, FlagLevel>(
  (Object.entries(CODES) as [string, string][]).flatMap(([level, codes]) => codes.split(' ').map((c) => [c, Number(level) as FlagLevel] as const)),
)

/** Niveau du drapeau d'un pays (code ISO en minuscules) ; null pour un drapeau personnalisé ou un code inconnu. */
export function flagLevel(code: string | undefined | null): FlagLevel | null {
  return (code && BY_CODE.get(code.toLowerCase())) || null
}

/** Niveau d'une question Drapeaux d'après son contenu. */
export function flagLevelOf(content: unknown): FlagLevel | null {
  const code = (content as { countryCode?: unknown } | null)?.countryCode
  return typeof code === 'string' ? flagLevel(code) : null
}

/** Pour trier : un drapeau sans niveau connu se range au milieu. */
export const flagRank = (content: unknown): number => flagLevelOf(content) ?? 3

/**
 * Niveaux visés pour un tableau de `n` drapeaux, du plus facile au plus dur, étalés sur les 5 niveaux
 * (6 drapeaux : Europe, Europe, Amériques, Asie, Afrique, Îles).
 */
export function levelSpread(n: number): FlagLevel[] {
  if (n <= 1) return [1]
  return Array.from({ length: n }, (_, k) => (Math.floor((k * 5) / n) + 1) as FlagLevel)
}

/** Afrique méditerranéenne : drapeaux assez connus, ils restent à 1 point. */
const MEDITERRANEAN_AFRICA = new Set(['ma', 'dz', 'tn', 'ly', 'eg'])
/** Moyen-Orient (sans la Turquie ni Israël, drapeaux très connus). */
const MIDDLE_EAST = new Set(['sa', 'ae', 'bh', 'iq', 'ir', 'jo', 'kw', 'lb', 'om', 'qa', 'sy', 'ye', 'ps'])

/**
 * Points d'un drapeau : 2 pour les vraiment difficiles (Afrique hors Méditerranée, Moyen-Orient, petites îles), 1 sinon.
 * Valeur proposée à la création ; l'animateur peut toujours la changer sur la question.
 */
export function flagPoints(code: string | undefined | null): 1 | 2 {
  const c = (code ?? '').toLowerCase()
  const level = flagLevel(c)
  if (level === 5 || MIDDLE_EAST.has(c)) return 2
  if (level === 4 && !MEDITERRANEAN_AFRICA.has(c)) return 2
  return 1
}

/** Points proposés pour une question Drapeaux d'après son contenu. */
export function flagPointsOf(content: unknown): 1 | 2 {
  const code = (content as { countryCode?: unknown } | null)?.countryCode
  return typeof code === 'string' ? flagPoints(code) : 1
}
