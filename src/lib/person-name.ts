import type { Person } from '@/formats/swap-face/definition'

/** Sépare un nom complet : le premier mot est le prénom, le reste le nom. */
export function splitFullName(full: string): Person {
  const words = full.trim().split(/\s+/).filter(Boolean)
  return { first: words[0] ?? '', last: words.slice(1).join(' ') }
}
