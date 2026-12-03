/**
 * Tolérance des réponses tapées.
 * Normalisation : accents retirés, minuscules, ponctuation remplacée par des espaces.
 */

const LIGATURES: Record<string, string> = {
  'œ': 'oe', 'Œ': 'oe', 'æ': 'ae', 'Æ': 'ae', 'ø': 'o', 'Ø': 'o',
  'ł': 'l', 'Ł': 'l', 'đ': 'd', 'Đ': 'd', 'ß': 'ss', 'ẞ': 'ss',
}

export function normalizeAnswer(s: string): string {
  return s
    .replace(/[œŒæÆøØłŁđĐßẞ]/g, (c) => LIGATURES[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Distance de Levenshtein, en programmation dynamique sur deux lignes. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length

  let prev = new Array<number>(b.length + 1)
  let curr = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    ;[prev, curr] = [curr, prev]
  }
  return prev[b.length]
}

/** Nombre de fautes tolérées selon la longueur de la réponse acceptée normalisée. */
export function allowedTypos(length: number): number {
  if (length <= 4) return 0
  if (length <= 8) return 1
  if (length <= 14) return 2
  return 3
}

function sortWords(s: string): string {
  return s.split(' ').sort().join(' ')
}

/**
 * Vrai si la saisie correspond à au moins une réponse acceptée, à une faute près
 * selon `allowedTypos`, directement ou avec les mots triés (ordre inversé accepté).
 */
export function matchesAnswer(input: string, accepted: string[]): boolean {
  const normInput = normalizeAnswer(input)
  if (normInput === '') return false
  const sortedInput = sortWords(normInput)

  return accepted.some((candidate) => {
    const normAccepted = normalizeAnswer(candidate)
    const limit = allowedTypos(normAccepted.length)
    return (
      editDistance(normInput, normAccepted) <= limit ||
      editDistance(sortedInput, sortWords(normAccepted)) <= limit
    )
  })
}
