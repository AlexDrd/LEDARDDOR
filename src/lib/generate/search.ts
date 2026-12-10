import { normalizeAnswer } from '@/lib/matching'

/**
 * Recherche par nom dans une liste de la base : tous les mots tapés doivent apparaître (accents et casse ignorés).
 * Les noms qui commencent par la recherche d'abord, puis ceux dont un mot commence par elle, puis le reste ; à égalité, le plus court.
 */
export function searchByName<T extends { name: string }>(items: readonly T[], query: string, limit = 8): T[] {
  const q = normalizeAnswer(query)
  const words = q.split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const score = (name: string) => (name.startsWith(q) ? 0 : name.split(/\s+/).some((w) => w.startsWith(words[0])) ? 1 : 2)
  return items
    .map((p) => ({ p, name: normalizeAnswer(p.name) }))
    .filter(({ name }) => words.every((w) => name.includes(w)))
    .sort((a, b) => score(a.name) - score(b.name) || a.name.length - b.name.length)
    .slice(0, limit)
    .map(({ p }) => p)
}
