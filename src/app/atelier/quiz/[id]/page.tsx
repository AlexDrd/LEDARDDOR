import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getQuiz, getQuizItemInputs, listQuestions, listThemes } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { QuizEditor, type QuestionChoice } from '@/components/QuizEditor'

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const quiz = await getQuiz(db, id)
  if (!quiz) notFound()
  const [items, themes, questions] = await Promise.all([getQuizItemInputs(db, id), listThemes(db), listQuestions(db)])
  const themeName = new Map(themes.map((t) => [t.id, t.name]))
  const choices: QuestionChoice[] = questions.map((q) => ({
    id: q.id,
    theme: themeName.get(q.themeId) ?? '—',
    label: (q.content?.swappedNames as string[] | undefined)?.join(' / ') ?? 'Question',
  }))
  return (
    <AtelierShell title={quiz.title} back={{ href: '/atelier', label: 'Atelier' }}>
      <QuizEditor quizId={id} initialItems={items} choices={choices} />
    </AtelierShell>
  )
}

export default function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-white">Chargement…</p>}>
      <Body params={params} />
    </Suspense>
  )
}
