import { SURPRISE_THEME } from '@/formats/intros'
import type { FormatId } from '@/formats/types'
import { flagLevelOf, flagRank, levelSpread, type FlagLevel } from '@/lib/flag-levels'
import { normalizeAnswer } from '@/lib/matching'
import { ImagesUnavailableError, NotEnoughError, shuffle, type Rand } from '@/lib/generate/random'
import type { QuestionRow, QuizRow } from './atelier'
import { fillReserve, type GenDb, type GenDeps } from './generate'

/** Taille d'une pioche par jeu : un tableau entier pour les jeux en tableau, une question sinon. */
export const DRAW_SIZE: Partial<Record<FormatId, number>> = { drapeaux: 6, raciste: 3 }
/** Jeux dont la pioche complète la réserve à la volée quand elle est vide (tirage rapide, sans réglage). */
const AUTO_FILL: Partial<Record<FormatId, string>> = { drapeaux: 'Drapeaux', raciste: SURPRISE_THEME }

export interface DrawRequest {
  format: FormatId
  count: number
  /** Limiter la pioche à un thème ; absent = tous les thèmes. */
  themeId?: string
  /** Quiz en cours d'édition : ses questions ne comptent pas comme « utilisées ailleurs ». */
  quizId: string
  /** Questions déjà dans le quiz (même pas encore enregistré) : jamais repiochées. */
  exclude: string[]
  /** Question remplacée (↻) : un drapeau est remplacé par un drapeau du même niveau. */
  like?: string
}

type Scope = Pick<DrawRequest, 'themeId' | 'quizId' | 'exclude'>
type DrawDeps = GenDeps & { db: GenDb; usage: Record<string, QuizRow[]> }

/** Question piochable : dans le thème, pas déjà dans le quiz, jamais utilisée dans un autre quiz. */
function freeIn(usage: Readonly<Record<string, QuizRow[]>>, req: Scope) {
  const excluded = new Set(req.exclude)
  return (q: QuestionRow) => (!req.themeId || q.themeId === req.themeId)
    && !excluded.has(q.id)
    && !(usage[q.id] ?? []).some((z) => z.id !== req.quizId)
}

/**
 * Questions du jeu demandé, au hasard, jamais utilisées dans un autre quiz ni déjà dans celui-ci.
 * Peut en renvoyer moins que `count` si la réserve est trop maigre.
 */
export function pickFromBank(
  questions: readonly QuestionRow[], usage: Readonly<Record<string, QuizRow[]>>, req: DrawRequest, rand: Rand,
): QuestionRow[] {
  const free = freeIn(usage, req)
  return shuffle(questions.filter((q) => q.format === req.format && free(q)), rand).slice(0, req.count)
}

/** Le thème où créer les questions qui manquent : celui choisi, sinon celui au nom du jeu (créé au besoin). */
async function fillTheme(req: DrawRequest, db: GenDb, name: string): Promise<string> {
  if (req.themeId) return req.themeId
  const wanted = normalizeAnswer(name)
  return (await db.listThemes()).find((t) => normalizeAnswer(t.name) === wanted)?.id ?? (await db.createTheme(name)).id
}

/**
 * Drapeaux : un tableau progressif. Les niveaux visés sont étalés (Europe → Îles du monde) ; chacun est pris dans la banque,
 * sinon créé à la volée ; à défaut, n'importe quel drapeau inédit. Le tableau est rangé du plus facile au plus dur.
 * ↻ sur un drapeau (`like`) : un drapeau du même niveau.
 */
async function drawFlags(req: DrawRequest, deps: DrawDeps): Promise<{ questions: QuestionRow[]; missing: number }> {
  const liked = req.like ? flagLevelOf(deps.questions.find((q) => q.id === req.like)?.content) : null
  const targets: (FlagLevel | null)[] = req.count === 1 ? [liked] : levelSpread(req.count)
  const free = freeIn(deps.usage, req)
  const pool = shuffle(deps.questions.filter((q) => q.format === 'drapeaux' && free(q)), deps.rand)
  const known = [...deps.questions]
  const out: QuestionRow[] = []
  const takeFromPool = (level: FlagLevel | null) => {
    const i = pool.findIndex((q) => level === null || flagLevelOf(q.content) === level)
    if (i < 0) return false
    out.push(...pool.splice(i, 1))
    return true
  }
  let themeId: string | undefined
  const failed: { error: Error | null } = { error: null }
  const create = async (level: FlagLevel | null, count: number) => {
    themeId ??= await fillTheme(req, deps.db, AUTO_FILL.drapeaux!)
    try {
      const made = await fillReserve({ themeId, count, request: { kind: 'drapeaux', ...(level ? { level } : {}) } }, { ...deps, questions: known })
      known.push(...made.questions)
      out.push(...made.questions)
      return made.created
    } catch (e) {
      if (!(e instanceof NotEnoughError || e instanceof ImagesUnavailableError)) throw e
      failed.error = e
      return 0
    }
  }

  let left = 0
  for (const level of targets) {
    if (takeFromPool(level)) continue
    if (level !== null && (await create(level, 1)) === 1) continue
    left++
  }
  // Niveau épuisé : n'importe quel drapeau inédit, de la banque puis créé.
  while (left > 0 && takeFromPool(null)) left--
  if (left > 0) left -= await create(null, left)
  // Rien du tout (images injoignables…) : on dit pourquoi plutôt que « plus de drapeaux ».
  if (out.length === 0 && failed.error instanceof ImagesUnavailableError) throw failed.error
  return { questions: [...out].sort((a, b) => flagRank(a.content) - flagRank(b.content)), missing: left }
}

/**
 * Pioche dans la banque ; pour les drapeaux et les têtes, ce qui manque est créé à la volée
 * (dans le thème choisi, sinon dans « Drapeaux » / « SURPRISE DU CHEF »), comme « Remplir la réserve ».
 */
export async function drawQuestions(req: DrawRequest, deps: DrawDeps): Promise<{ questions: QuestionRow[]; missing: number }> {
  if (req.format === 'drapeaux') return drawFlags(req, deps)
  const picked = pickFromBank(deps.questions, deps.usage, req, deps.rand)
  const missing = req.count - picked.length
  const fallbackTheme = AUTO_FILL[req.format]
  if (missing <= 0 || !fallbackTheme) return { questions: picked, missing: Math.max(0, missing) }

  const themeId = await fillTheme(req, deps.db, fallbackTheme)
  const made = await fillReserve({ themeId, count: missing, request: { kind: req.format as 'raciste' } }, deps)
  return { questions: [...picked, ...made.questions], missing: missing - made.created }
}

/**
 * « + 1 au hasard » : un jeu tiré au sort parmi ceux qui ont encore une question inédite dans le thème (chaque jeu a la même chance),
 * puis une pioche de ce jeu : un tableau entier pour les jeux en tableau (6 drapeaux, 3 têtes), une question sinon.
 */
export async function drawAny(req: Scope, deps: DrawDeps): Promise<{ questions: QuestionRow[]; missing: number; format: FormatId | null }> {
  const free = freeIn(deps.usage, req)
  const formats = [...new Set(deps.questions.filter(free).map((q) => q.format))].sort()
  if (formats.length === 0) return { questions: [], missing: 0, format: null }
  const format = formats[Math.min(formats.length - 1, Math.floor(deps.rand() * formats.length))]
  const drawn = await drawQuestions({ ...req, format, count: DRAW_SIZE[format] ?? 1 }, deps)
  return { ...drawn, format }
}
