/** Nombre saisi à la française : virgule décimale, espaces comme séparateurs de milliers, signe moins « − » (U+2212) accepté. `null` si illisible. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[\s  ]/g, '').replace(/^−/, '-').replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean)) return null
  const n = Number(clean)
  return Number.isFinite(n) ? n : null
}

/** Inverse de parseNumber : virgule décimale, sans séparateur de milliers ni notation exponentielle. */
export function formatNumber(n: number): string {
  return n.toLocaleString('fr-FR', { useGrouping: false, maximumFractionDigits: 20 })
}

/** Affichage (télé, télécommande) : 1 411 750 000 ; 1 234,5 (séparateur U+202F selon fr-FR). */
export function formatDisplayNumber(n: number): string {
  return n.toLocaleString('fr-FR')
}
