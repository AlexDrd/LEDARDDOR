import type { ImageCandidate } from '@/server/wikimedia'

/** Index suivant dans une liste circulaire de `n` éléments ; -1 si la liste est vide. `current` = -1 : aucun actif. */
export function wrapIndex(current: number, delta: 1 | -1, n: number): number {
  if (n <= 0) return -1
  if (current < 0) return delta === 1 ? 0 : n - 1
  return (current + delta + n) % n
}

const norm = (s: string) => s.replace(/_/g, ' ').trim().toLowerCase()

/** Candidat Commons dont le nom de fichier est celui de la photo principale (titres sans préfixe ni extension). */
export function matchPhoto(candidates: ImageCandidate[], mainImage: string): ImageCandidate | null {
  // Les titres des candidats sont déjà sans préfixe ni extension : seule la photo principale est nettoyée.
  const wanted = norm(mainImage.replace(/^(File|Fichier):/i, '').replace(/\.[^.]+$/, ''))
  return candidates.find((c) => norm(c.title) === wanted) ?? null
}

/** Adresse frwiki (fichiers locaux ou Commons) d'un fichier (suit les redirections côté serveur), en 960 px. */
export function mainImageUrl(mainImage: string): string {
  return `https://fr.wikipedia.org/wiki/Special:FilePath/${encodeURIComponent(mainImage)}?width=960`
}
