import type { FormatId } from '@/formats/types'
import { normalizeAnswer } from '@/lib/matching'
import { shuffle, type Rand } from '@/lib/generate/random'
import type { QuestionRow, QuizRow } from './atelier'
import { fillReserve, type GenDb, type GenDeps } from './generate'

/** Taille d'une pioche par jeu : un tableau entier pour les jeux en tableau, une question sinon. */
export const DRAW_SIZE: Partial<Record<FormatId, number>> = { drapeaux: 6, raciste: 3 }
/** Jeux dont la pioche complète la réserve à la volée quand elle est vide (tirage rapide, sans réglage). */
const AUTO_FILL: Partial<Record<FormatId, string>> = { drapeaux: 'Drapeaux', raciste: 'Le jeu du raciste' }

export interface DrawRequest {
  format: FormatId
  count: number
  /** Limiter la pioche à un thème ; absent = tous les thèmes. */
  themeId?: string
  /** Quiz en cours d'édition : ses questions ne comptent pas comme « utilisées ailleurs ». */
  quizId: string
  /** Questions déjà dans le quiz (même pas encore enregistré) : jamais repiochées. */
  exclude: string[]
}

/**
 * Questions du jeu demandé, au hasard, jamais utilisées dans un autre quiz ni déjà dans celui-ci.
 * Peut en renvoyer moins que `count` si la réserve est trop maigre.
 */
export function pickFromBank(
  questions: readonly QuestionRow[], usage: Readonly<Record<string, QuizRow[]>>, req: DrawRequest, rand: Rand,
): QuestionRow[] {
  const excluded = new Set(req.exclude)
  const pool = questions.filter((q) =>
    q.format === req.format
    && (!req.themeId || q.themeId === req.themeId)
    && !excluded.has(q.id)
    && !(usage[q.id] ?? []).some((z) => z.id !== req.quizId))
  return shuffle(pool, rand).slice(0, req.count)
}

/**
 * Pioche dans la banque ; pour les drapeaux et les têtes, ce qui manque est créé à la volée
 * (dans le thème choisi, sinon dans « Drapeaux » / « Le jeu du raciste »), comme « Remplir la réserve ».
 */
export async function drawQuestions(
  req: DrawRequest,
  deps: GenDeps & { db: GenDb; usage: Record<string, QuizRow[]> },
): Promise<{ questions: QuestionRow[]; missing: number }> {
  const picked = pickFromBank(deps.questions, deps.usage, req, deps.rand)
  const missing = req.count - picked.length
  const fallbackTheme = AUTO_FILL[req.format]
  if (missing <= 0 || !fallbackTheme) return { questions: picked, missing: Math.max(0, missing) }

  let themeId = req.themeId
  if (!themeId) {
    const wanted = normalizeAnswer(fallbackTheme)
    themeId = (await deps.db.listThemes()).find((t) => normalizeAnswer(t.name) === wanted)?.id ?? (await deps.db.createTheme(fallbackTheme)).id
  }
  const made = await fillReserve({ themeId, count: missing, request: { kind: req.format as 'drapeaux' | 'raciste' } }, deps)
  return { questions: [...picked, ...made.questions], missing: missing - made.created }
}
