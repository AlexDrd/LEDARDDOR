import type { PeopleCategory, RefPerson } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, weightedOrder, type Rand } from './random'

/** `grid` : catégories des visages déjà dans la grille (tirage de remplacement) ; les quotas « Tout » s'appliquent à la grille entière. */
export interface FacesOptions { categories: PeopleCategory[] | 'all'; count?: number; exclude: ReadonlySet<string>; grid?: readonly PeopleCategory[] }

/**
 * « Tout » : part de chaque famille dans la grille (somme 1), pour un vrai mélange : sur 20 visages,
 * 4 personnages, 4 cinéma, 3 musique, 3 sport, 2 politique, 2 télé-internet, 1 histoire-sciences-arts, 1 aventurier.
 */
export const MIX: readonly { cats: readonly PeopleCategory[]; share: number }[] = [
  { cats: ['manga', 'jeu-video', 'dessin-anime'], share: 0.2 },
  { cats: ['cinema'], share: 0.2 },
  { cats: ['musique'], share: 0.15 },
  { cats: ['sport'], share: 0.15 },
  { cats: ['politique'], share: 0.1 },
  { cats: ['tele'], share: 0.1 },
  { cats: ['histoire'], share: 0.05 },
  { cats: ['aventure'], share: 0.05 },
]

/** Quotas entiers par famille pour `total` visages (plus forts restes). */
function quotas(total: number): number[] {
  const raw = MIX.map((g) => g.share * total)
  const q = raw.map(Math.floor)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (let k = 0; k < total - q.reduce((a, b) => a + b, 0); k++) q[order[k % order.length][1]]++
  return q
}

/**
 * Mémoire : `count` personnes (20 par défaut), tirées selon la notoriété puissance 4 (les très connus dominent :
 * la traîne de milliers de personnalités moyennes l'emporterait sinon). « Tout » remplit les quotas de MIX
 * (une famille trop maigre cède sa place aux autres).
 */
export function pickFaces(people: readonly RefPerson[], o: FacesOptions, rand: Rand): RefPerson[] {
  const count = o.count ?? 20
  const pool = people.filter((p) => (o.categories === 'all' || o.categories.includes(p.category)) && !o.exclude.has(normalizeAnswer(p.name)))
  if (pool.length < count) throw new NotEnoughError(`Plus assez de visages inédits dans ces catégories (${pool.length} pour ${count}).`)
  const ordered = weightedOrder(pool, (p) => p.fame ** 4, rand)
  if (o.categories !== 'all') return ordered.slice(0, count)

  // Places manquantes par famille, compte tenu de la grille existante ; attribuées une à une à la plus en manque.
  const grid = o.grid ?? []
  const need = quotas(grid.length + count).map((n, i) => n - grid.filter((c) => MIX[i].cats.includes(c)).length)
  const slots: number[] = []
  for (let k = 0; k < count; k++) {
    const max = Math.max(...need)
    if (max <= 0) break
    const best = need.flatMap((n, i) => (n === max ? [i] : []))
    const g = best[Math.floor(rand() * best.length)]
    need[g]--
    slots.push(g)
  }
  const chosen = new Set<RefPerson>()
  for (const g of slots) {
    const p = ordered.find((x) => !chosen.has(x) && MIX[g].cats.includes(x.category))
    if (p) chosen.add(p)
  }
  for (const p of ordered) {
    if (chosen.size >= count) break
    chosen.add(p)
  }
  // Ordre d'affichage mélangé (celui du tirage), pas regroupé par famille.
  return ordered.filter((p) => chosen.has(p))
}
