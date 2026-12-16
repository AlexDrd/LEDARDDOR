/**
 * Inverse le sens d'une consigne de Classement ou de Comparaison :
 * « Du plus bas au plus haut » → « Du plus haut au plus bas », « Lequel est le plus grand ? » → « … le plus petit ? ».
 * Chaque « plus/moins + adjectif » est retourné : l'adjectif par son contraire s'il est connu, sinon plus ↔ moins.
 */

type Slot = 'm' | 'f' | 'mp' | 'fp'
type Forms = Record<Slot, string>

const f = (m: string, fem: string, mp: string, fp: string): Forms => ({ m, f: fem, mp, fp })

/** Adjectifs et leur contraire, à toutes les formes (masculin, féminin, pluriels). */
const OPPOSITES: [Forms, Forms][] = [
  [f('grand', 'grande', 'grands', 'grandes'), f('petit', 'petite', 'petits', 'petites')],
  [f('haut', 'haute', 'hauts', 'hautes'), f('bas', 'basse', 'bas', 'basses')],
  [f('long', 'longue', 'longs', 'longues'), f('court', 'courte', 'courts', 'courtes')],
  [f('lourd', 'lourde', 'lourds', 'lourdes'), f('léger', 'légère', 'légers', 'légères')],
  [f('rapide', 'rapide', 'rapides', 'rapides'), f('lent', 'lente', 'lents', 'lentes')],
  [f('ancien', 'ancienne', 'anciens', 'anciennes'), f('récent', 'récente', 'récents', 'récentes')],
  [f('vieux', 'vieille', 'vieux', 'vieilles'), f('jeune', 'jeune', 'jeunes', 'jeunes')],
  [f('chaud', 'chaude', 'chauds', 'chaudes'), f('froid', 'froide', 'froids', 'froides')],
  [f('large', 'large', 'larges', 'larges'), f('étroit', 'étroite', 'étroits', 'étroites')],
]

const SLOTS: Slot[] = ['m', 'f', 'mp', 'fp']

/** Contraire de `word` ; l'article qui précède « plus/moins » départage les formes identiques (rapide, jeune…). */
function opposite(word: string, article: string | undefined): string | null {
  const w = word.toLowerCase()
  for (const [x, y] of OPPOSITES) {
    for (const [from, to] of [[x, y], [y, x]] as const) {
      const slots = SLOTS.filter((s) => from[s] === w)
      if (slots.length === 0) continue
      const art = article?.toLowerCase()
      const wanted: Slot[] = art === 'la' ? ['f', 'fp'] : art === 'les' ? ['mp', 'fp'] : ['m', 'mp']
      const slot = slots.find((s) => wanted.includes(s)) ?? slots[0]
      return to[slot]
    }
  }
  return null
}

const sameCase = (model: string, word: string) =>
  model[0] === model[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1) : word

/** Consigne inversée, ou null si elle ne contient aucun « plus/moins + adjectif » (à réécrire à la main). */
export function invertPrompt(prompt: string): string | null {
  let found = false
  const out = prompt.replace(/(\b(le|la|les)\s+)?\b(plus|moins)(\s+)([\p{L}’'-]+)/giu, (
    _match, head: string | undefined, article: string | undefined, degree: string, gap: string, word: string,
  ) => {
    found = true
    head ??= ''
    const other = opposite(word, article)
    if (other) return `${head}${degree}${gap}${sameCase(word, other)}`
    const flipped = degree.toLowerCase() === 'plus' ? 'moins' : 'plus'
    return `${head}${sameCase(degree, flipped)}${gap}${word}`
  })
  return found ? out : null
}
