/** Couleurs d'équipe proposées (tons « joyaux », lisibles sur le velours avec un liseré doré). */
export const TEAM_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Rubis', hex: '#C2253B' },
  { name: 'Saphir', hex: '#2457C5' },
  { name: 'Émeraude', hex: '#1E8E5A' },
  { name: 'Topaze', hex: '#E0A21B' },
  { name: 'Améthyste', hex: '#7B3FB8' },
  { name: 'Turquoise', hex: '#12A3A3' },
  { name: 'Corail', hex: '#E8603C' },
  { name: 'Rose', hex: '#D63C8A' },
  { name: 'Ciel', hex: '#3FA7E0' },
  { name: 'Anis', hex: '#8DBF2E' },
  { name: 'Argent', hex: '#8A8F98' },
  { name: 'Ébène', hex: '#1B1B1F' },
]

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

/** Couleurs par défaut pour n équipes (toutes différentes). */
export function defaultTeamColors(n: number): string[] {
  return TEAM_COLORS.slice(0, n).map((c) => c.hex)
}

/** Texte lisible sur un fond de cette couleur : sombre sur les couleurs claires, blanc sinon. */
export function textOn(hex: string): '#2B0710' | '#FFFFFF' {
  if (!HEX_COLOR.test(hex)) return '#FFFFFF'
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luminance > 0.35 ? '#2B0710' : '#FFFFFF'
}

/** Nom de la couleur si elle fait partie de la palette. */
export function colorName(hex: string): string | null {
  return TEAM_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? null
}
