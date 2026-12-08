/**
 * Réponses tapées : jeu précis, aucune faute de frappe tolérée.
 * Seules différences ignorées : accents, majuscules, ponctuation et espaces en trop.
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

function sortWords(s: string): string {
  return s.split(' ').sort().join(' ')
}

/**
 * Vrai si la saisie est exactement l'une des réponses acceptées (après `normalizeAnswer`).
 * `anyOrder` : l'ordre des mots est libre (« MATHY Teddy » pour « Teddy MATHY »).
 */
export function matchesAnswer(input: string, accepted: string[], { anyOrder = false }: { anyOrder?: boolean } = {}): boolean {
  const normInput = normalizeAnswer(input)
  if (normInput === '') return false
  return accepted.some((candidate) => {
    const normAccepted = normalizeAnswer(candidate)
    return normInput === normAccepted || (anyOrder && sortWords(normInput) === sortWords(normAccepted))
  })
}
