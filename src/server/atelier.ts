import type { SupabaseClient } from '@supabase/supabase-js'
import { validateQuestionContent } from '@/formats/registry'
import type { FormatId } from '@/formats/types'
import type { ItemKind } from '@/engine/types'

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
  const n = name.trim()
  if (!n) throw new Error('Le nom du thème est obligatoire.')
  return check(await db.from('themes').insert({ name: n }).select('id').single(), 'createTheme') as { id: string }
}

export async function saveQuestion(
  db: SupabaseClient,
  input: { id?: string; themeId: string; format: FormatId; content: unknown; points: number },
): Promise<{ id: string }> {
  const v = validateQuestionContent(input.format, input.content)
  if (!v.ok) throw new QuestionInvalidError(v.errors)
  if (!Number.isInteger(input.points) || input.points < 0) throw new QuestionInvalidError(['points : entier positif attendu'])
  const row = { theme_id: input.themeId, format: input.format, content: input.content, points: input.points }
  if (input.id) {
    check(await db.from('questions').update({ ...row, updated_at: new Date().toISOString() }).eq('id', input.id), 'saveQuestion')
    return { id: input.id }
  }
  return check(await db.from('questions').insert(row).select('id').single(), 'saveQuestion') as { id: string }
}

/** Retire d'abord la question des quiz (sinon l'élément resterait « question » sans question). */
export async function deleteQuestion(db: SupabaseClient, id: string): Promise<void> {
  check(await db.from('quiz_items').delete().eq('question_id', id), 'deleteQuestion(éléments)')
  check(await db.from('questions').delete().eq('id', id), 'deleteQuestion')
}

export async function createQuiz(db: SupabaseClient, title: string): Promise<{ id: string }> {
  const t = title.trim()
  if (!t) throw new Error('Le titre du quiz est obligatoire.')
  return check(await db.from('quizzes').insert({ title: t }).select('id').single(), 'createQuiz') as { id: string }
}

/** Remplace tous les éléments du quiz ; positions 0..n-1. */
export async function setQuizItems(db: SupabaseClient, quizId: string, items: QuizItemInput[]): Promise<void> {
  for (const [i, it] of items.entries()) {
    if (it.kind === 'question' && !it.questionId) throw new Error(`Élément ${i + 1} : question manquante.`)
  }
  check(await db.from('quiz_items').delete().eq('quiz_id', quizId), 'setQuizItems(suppression)')
  if (items.length === 0) return
  check(await db.from('quiz_items').insert(items.map((it, i) => ({
    quiz_id: quizId, position: i, kind: it.kind,
    question_id: it.kind === 'question' ? it.questionId : null,
    label: it.label?.trim() || null,
  }))), 'setQuizItems(insertion)')
}

export async function listThemes(db: SupabaseClient): Promise<ThemeRow[]> {
  return check(await db.from('themes').select('id, name').order('name'), 'listThemes') as ThemeRow[]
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
