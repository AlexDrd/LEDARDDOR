import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getQuestion, getTheme } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { isFormatId } from '@/formats/registry'
import { FormatEditor } from '@/formats/ui'
import { safeReturnTo } from '@/client/quiz-draft'

type SearchParams = Promise<{ retour?: string | string[] }>

async function Body({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const q = await getQuestion(db, id)
  if (!q || !isFormatId(q.format)) notFound()
  const theme = await getTheme(db, q.themeId)
  // Venue de l'éditeur d'un quiz : on y revient (retour et enregistrement), ses modifications sont gardées.
  const retour = (await searchParams).retour
  const returnTo = safeReturnTo(Array.isArray(retour) ? retour[0] : retour)
  const back = returnTo ? { href: returnTo, label: 'Retour au quiz' } : { href: `/atelier/themes/${q.themeId}`, label: theme?.name ?? 'Thème' }
  return (
    <AtelierShell title="Modifier la question" back={back}>
      <FormatEditor format={q.format} themeId={q.themeId} questionId={q.id} initial={q.content} initialPoints={q.points} returnTo={returnTo} />
    </AtelierShell>
  )
}

export default function EditQuestionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-6 text-cream">Chargement…</p>}>
      <Body params={params} searchParams={searchParams} />
    </Suspense>
  )
}
