import { normalizeAnswer } from '@/lib/matching'
import type { FormatId } from './types'

/** Une ligne de la liste d'un thème, déjà résumée côté serveur. */
export interface ThemeQuestionItem {
  id: string
  format: FormatId
  summary: string
  points: number
  /** Titres des quiz qui l'utilisent déjà (vide : jamais utilisée). */
  usedIn: string[]
}

export type UsageFilter = 'all' | 'unused' | 'used'

export interface QuestionGroup {
  format: FormatId
  label: string
  items: ThemeQuestionItem[]
  /** Total du jeu dans le thème, avant filtre. */
  total: number
  /** Jamais utilisées, avant filtre. */
  unused: number
}

/**
 * Regroupe les questions par jeu, dans l'ordre des jeux donné, puis applique le filtre d'usage et la
 * recherche (sans accents ni casse, tous les mots doivent apparaître). Un jeu sans question n'apparaît pas ;
 * un jeu dont le filtre vide la liste reste, avec ses compteurs, pour qu'on sache qu'il existe.
 */
export function groupQuestions(
  items: ThemeQuestionItem[],
  order: { id: FormatId; label: string }[],
  filter: UsageFilter = 'all',
  query = '',
): QuestionGroup[] {
  const words = normalizeAnswer(query).split(' ').filter(Boolean)
  const keep = (q: ThemeQuestionItem) => {
    if (filter === 'unused' && q.usedIn.length > 0) return false
    if (filter === 'used' && q.usedIn.length === 0) return false
    if (words.length === 0) return true
    const text = normalizeAnswer(`${q.summary} ${q.usedIn.join(' ')}`)
    return words.every((w) => text.includes(w))
  }
  return order.flatMap((f) => {
    const all = items.filter((q) => q.format === f.id)
    if (all.length === 0) return []
    return [{
      format: f.id,
      label: f.label,
      items: all.filter(keep),
      total: all.length,
      unused: all.filter((q) => q.usedIn.length === 0).length,
    }]
  })
}
