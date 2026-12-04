/** Nombre saisi à la française : virgule décimale, espaces comme séparateurs de milliers. `null` si illisible. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean)) return null
  const n = Number(clean)
  return Number.isFinite(n) ? n : null
}

/** Inverse de parseNumber : virgule décimale, sans séparateur de milliers ni notation exponentielle. */
export function formatNumber(n: number): string {
  return n.toLocaleString('fr-FR', { useGrouping: false, maximumFractionDigits: 20 })
}
