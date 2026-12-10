'use server'

import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import * as atelier from '@/server/atelier'
import type { FormatId } from '@/formats/types'
import type { ItemKind } from '@/engine/types'

export async function createTheme(name: string): Promise<{ id: string }> {
  await requireHost()
  return atelier.createTheme(getSupabaseAdmin(), name)
}

export async function deleteTheme(id: string): Promise<void> {
  await requireHost()
  return atelier.deleteTheme(getSupabaseAdmin(), id)
}

export async function saveQuestion(input: {
  id?: string; themeId: string; format: FormatId; content: unknown; points: number
}): Promise<{ id: string }> {
  await requireHost()
  return atelier.saveQuestion(getSupabaseAdmin(), input)
}

export async function deleteQuestion(id: string): Promise<void> {
  await requireHost()
  return atelier.deleteQuestion(getSupabaseAdmin(), id)
}

export async function createQuiz(title: string): Promise<{ id: string }> {
  await requireHost()
  return atelier.createQuiz(getSupabaseAdmin(), title)
}

export async function deleteQuiz(id: string): Promise<void> {
  await requireHost()
  return atelier.deleteQuiz(getSupabaseAdmin(), id)
}

export async function setQuizItems(
  quizId: string,
  items: { kind: ItemKind; questionId?: string; label?: string }[],
): Promise<void> {
  await requireHost()
  return atelier.setQuizItems(getSupabaseAdmin(), quizId, items)
}
