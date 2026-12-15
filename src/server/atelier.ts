import type { SupabaseClient } from '@supabase/supabase-js'
import { getFormat, validateQuestionContent } from '@/formats/registry'
import type { FormatId } from '@/formats/types'
import type { ItemKind } from '@/engine/types'
import { IdInput, NameInput, QuizItemsInput, SaveQuestionInput, parseInput } from './atelier-input'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

export class QuestionInvalidError extends Error {
  constructor(public errors: string[]) {
    super(errors.join(' ; '))
  }
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} : ${res.error.message}`)
  return res.data
}

export interface ThemeRow { id: string; name: string }
export interface QuestionRow { id: string; themeId: string; format: FormatId; content: any; points: number }
export interface QuizRow { id: string; title: string }
export interface QuizItemInput { kind: ItemKind; questionId?: string; label?: string }

const toQuestion = (r: Row): QuestionRow => ({
  id: r.id, themeId: r.theme_id, format: r.format, content: r.content, points: r.points,
})

export async function createTheme(db: SupabaseClient, name: string): Promise<{ id: string }> {
  const n = parseInput(NameInput, name, 'Nom du thème')
  return check(await db.from('themes').insert({ name: n }).select('id').single(), 'createTheme') as { id: string }
}

export async function saveQuestion(
  db: SupabaseClient,
  input: { id?: string; themeId: string; format: FormatId; content: unknown; points: number },
): Promise<{ id: string }> {
  input = parseInput(SaveQuestionInput, input, 'Question') as typeof input
  const v = validateQuestionContent(input.format, input.content)
  if (!v.ok) throw new QuestionInvalidError(v.errors)
  const row = { theme_id: input.themeId, format: input.format, content: getFormat(input.format).schema.parse(input.content), points: input.points }
  if (input.id) {
    const rows = check(
      await db.from('questions').update({ ...row, updated_at: new Date().toISOString() }).eq('id', input.id).select('id'),
      'saveQuestion',
    ) as Row[]
    if (rows.length === 0) throw new Error('Question introuvable.')
    return { id: input.id }
  }
  return check(await db.from('questions').insert(row).select('id').single(), 'saveQuestion') as { id: string }
}

/** Retire d'abord la question des quiz (sinon l'élément resterait « question » sans question). */
export async function deleteQuestion(db: SupabaseClient, id: string): Promise<void> {
  id = parseInput(IdInput, id, 'Question')
  check(await db.from('quiz_items').delete().eq('question_id', id), 'deleteQuestion(éléments)')
  check(await db.from('questions').delete().eq('id', id), 'deleteQuestion')
}

/** Supprime le thème et toutes ses questions ; comme `deleteQuestion`, elles sont d'abord retirées des quiz. */
export async function deleteTheme(db: SupabaseClient, id: string): Promise<void> {
  id = parseInput(IdInput, id, 'Thème')
  const questions = check(await db.from('questions').select('id').eq('theme_id', id), 'deleteTheme(questions)') as Row[]
  if (questions.length) {
    check(await db.from('quiz_items').delete().in('question_id', questions.map((q) => q.id)), 'deleteTheme(éléments)')
  }
  check(await db.from('themes').delete().eq('id', id), 'deleteTheme')
}

export async function createQuiz(db: SupabaseClient, title: string): Promise<{ id: string }> {
  const t = parseInput(NameInput, title, 'Titre du quiz')
  return check(await db.from('quizzes').insert({ title: t }).select('id').single(), 'createQuiz') as { id: string }
}

/** Supprime le quiz, ses éléments et les parties jouées avec (une partie pas terminée s'arrête : ses écrans affichent « Partie introuvable »). */
export async function deleteQuiz(db: SupabaseClient, id: string): Promise<void> {
  id = parseInput(IdInput, id, 'Quiz')
  check(await db.from('games').delete().eq('quiz_id', id), 'deleteQuiz(parties)')
  check(await db.from('quizzes').delete().eq('id', id), 'deleteQuiz')
}

/** Parties par quiz : `total` jouées ou en cours, dont `open` pas terminées (id du quiz → compte ; absent = aucune). */
export async function countGamesByQuiz(db: SupabaseClient): Promise<Record<string, { total: number; open: number }>> {
  const rows = check(await db.from('games').select('quiz_id, ended_at'), 'countGamesByQuiz') as Row[]
  const counts: Record<string, { total: number; open: number }> = {}
  for (const r of rows) {
    const c = (counts[r.quiz_id] ??= { total: 0, open: 0 })
    c.total++
    if (!r.ended_at) c.open++
  }
  return counts
}

/** Remplace tous les éléments du quiz ; positions 0..n-1. Sans transaction : on vérifie d'abord, et on restaure l'ancien contenu si l'insertion échoue. */
export async function setQuizItems(db: SupabaseClient, quizId: string, items: QuizItemInput[]): Promise<void> {
  quizId = parseInput(IdInput, quizId, 'Quiz')
  items = parseInput(QuizItemsInput, items, 'Éléments du quiz') as QuizItemInput[]
  const wanted = [...new Set(items.flatMap((it) => (it.kind === 'question' ? [it.questionId!] : [])))]
  if (wanted.length) {
    const found = new Set((check(await db.from('questions').select('id').in('id', wanted), 'setQuizItems(vérification)') as Row[]).map((r) => r.id))
    const missing = wanted.filter((q) => !found.has(q))
    if (missing.length) throw new Error(`Question introuvable (supprimée ?) : ${missing.length} élément(s). Quiz inchangé.`)
  }
  const previous = check(
    await db.from('quiz_items').select('position, kind, question_id, label').eq('quiz_id', quizId).order('position'),
    'setQuizItems(lecture)',
  ) as Row[]
  check(await db.from('quiz_items').delete().eq('quiz_id', quizId), 'setQuizItems(suppression)')
  if (items.length === 0) return
  const res = await db.from('quiz_items').insert(items.map((it, i) => ({
    quiz_id: quizId, position: i, kind: it.kind,
    question_id: it.kind === 'question' ? it.questionId : null,
    label: it.label?.trim() || null,
  })))
  if (res.error) {
    if (previous.length) await db.from('quiz_items').insert(previous.map((r) => ({ ...r, quiz_id: quizId })))
    throw new Error(`setQuizItems(insertion) : ${res.error.message}`)
  }
}

export async function listThemes(db: SupabaseClient): Promise<ThemeRow[]> {
  return check(await db.from('themes').select('id, name').order('name'), 'listThemes') as ThemeRow[]
}
/** Quiz où chaque question est utilisée (id de la question → quiz triés par titre, sans doublon ; absente = jamais utilisée). */
export async function questionUsage(db: SupabaseClient): Promise<Record<string, QuizRow[]>> {
  const rows = check(
    await db.from('quiz_items').select('question_id, quizzes(id, title)').not('question_id', 'is', null),
    'questionUsage',
  ) as Row[]
  const usage: Record<string, QuizRow[]> = {}
  for (const r of rows) {
    const quiz = Array.isArray(r.quizzes) ? r.quizzes[0] : r.quizzes
    if (!quiz) continue
    const list = (usage[r.question_id] ??= [])
    if (!list.some((q) => q.id === quiz.id)) list.push({ id: quiz.id, title: quiz.title })
  }
  for (const list of Object.values(usage)) list.sort((a, b) => a.title.localeCompare(b.title, 'fr'))
  return usage
}

/** Questions d'un thème : en tout, et déjà utilisées dans au moins un quiz (le reste est inédit). */
export interface ThemeStats { total: number; used: number }

/** Compte par thème ; `used` = identifiants des questions présentes dans au moins un quiz. */
export function tallyThemeStats(questions: readonly { id: string; themeId: string }[], used: ReadonlySet<string>): Record<string, ThemeStats> {
  const stats: Record<string, ThemeStats> = {}
  for (const q of questions) {
    const s = (stats[q.themeId] ??= { total: 0, used: 0 })
    s.total++
    if (used.has(q.id)) s.used++
  }
  return stats
}

/** Liste des thèmes de l'atelier : total, utilisées et restantes par thème (absent = thème vide). */
export async function themeStats(db: SupabaseClient): Promise<Record<string, ThemeStats>> {
  const [questions, items] = await Promise.all([
    db.from('questions').select('id, theme_id'),
    db.from('quiz_items').select('question_id').not('question_id', 'is', null),
  ])
  const qs = (check(questions, 'themeStats(questions)') as Row[]).map((r) => ({ id: r.id as string, themeId: r.theme_id as string }))
  const used = new Set((check(items, 'themeStats(quiz_items)') as Row[]).map((r) => r.question_id as string))
  return tallyThemeStats(qs, used)
}

/** Nombre de questions par thème (id du thème → nombre ; absent = 0). */
export async function countQuestionsByTheme(db: SupabaseClient): Promise<Record<string, number>> {
  const rows = check(await db.from('questions').select('theme_id'), 'countQuestionsByTheme') as Row[]
  const counts: Record<string, number> = {}
  for (const r of rows) counts[r.theme_id] = (counts[r.theme_id] ?? 0) + 1
  return counts
}
export async function getTheme(db: SupabaseClient, id: string): Promise<ThemeRow | null> {
  return check(await db.from('themes').select('id, name').eq('id', id).maybeSingle(), 'getTheme') as ThemeRow | null
}
export async function listQuizzes(db: SupabaseClient): Promise<QuizRow[]> {
  return check(await db.from('quizzes').select('id, title').order('title'), 'listQuizzes') as QuizRow[]
}
export async function getQuiz(db: SupabaseClient, id: string): Promise<QuizRow | null> {
  return check(await db.from('quizzes').select('id, title').eq('id', id).maybeSingle(), 'getQuiz') as QuizRow | null
}
export async function listQuestions(db: SupabaseClient, themeId?: string): Promise<QuestionRow[]> {
  let q = db.from('questions').select('id, theme_id, format, content, points').order('created_at')
  if (themeId) q = q.eq('theme_id', themeId)
  return (check(await q, 'listQuestions') as Row[]).map(toQuestion)
}
export async function getQuestion(db: SupabaseClient, id: string): Promise<QuestionRow | null> {
  const r = check(await db.from('questions').select('id, theme_id, format, content, points').eq('id', id).maybeSingle(), 'getQuestion')
  return r ? toQuestion(r) : null
}
export async function getQuizItemInputs(db: SupabaseClient, quizId: string): Promise<QuizItemInput[]> {
  const rows = check(
    await db.from('quiz_items').select('kind, question_id, label').eq('quiz_id', quizId).order('position'),
    'getQuizItemInputs',
  ) as Row[]
  return rows.map((r) => ({ kind: r.kind, questionId: r.question_id ?? undefined, label: r.label ?? undefined }))
}
