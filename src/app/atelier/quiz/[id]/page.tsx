import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getQuiz, getQuizItemInputs, listQuestions, listThemes, questionUsage } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { QuizEditor, type QuestionChoice } from '@/components/QuizEditor'
import { questionLabel } from '@/formats/registry'

type SearchParams = Promise<{ ajout?: string | string[] }>
const UUID = /^[0-9a-f-]{36}$/i

async function Body({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const quiz = await getQuiz(db, id)
  if (!quiz) notFound()
  const [items, themes, questions, usage] = await Promise.all([getQuizItemInputs(db, id), listThemes(db), listQuestions(db), questionUsage(db)])
  const themeName = new Map(themes.map((t) => [t.id, t.name]))
  const choices: QuestionChoice[] = questions.map((q) => ({
    id: q.id,
    theme: themeName.get(q.themeId) ?? '—',
    label: questionLabel(q),
    format: q.format,
    points: q.points,
    // Les autres quiz seulement : celui qu'on édite ne compte pas.
    usedIn: (usage[q.id] ?? []).filter((z) => z.id !== id).map((z) => z.title),
  }))
  // Retour d'une question créée depuis ce quiz : l'éditeur l'ajoute à la fin.
  const ajout = (await searchParams).ajout
  const added = (Array.isArray(ajout) ? ajout[0] : ajout) ?? ''
  return (
    <AtelierShell title={quiz.title} back={{ href: '/atelier', label: 'Atelier' }}>
      <QuizEditor quizId={id} initialItems={items} choices={choices} themes={themes}
        {...(UUID.test(added) && questions.some((q) => q.id === added) ? { added } : {})} />
    </AtelierShell>
  )
}

export default function QuizPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-6 text-cream">Chargement…</p>}>
      <Body params={params} searchParams={searchParams} />
    </Suspense>
  )
}
