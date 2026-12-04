import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getQuestion, getTheme } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { isFormatId } from '@/formats/registry'
import { FormatEditor } from '@/formats/ui'

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const q = await getQuestion(db, id)
  if (!q || !isFormatId(q.format)) notFound()
  const theme = await getTheme(db, q.themeId)
  return (
    <AtelierShell title="Modifier la question" back={{ href: `/atelier/themes/${q.themeId}`, label: theme?.name ?? 'Thème' }}>
      <FormatEditor format={q.format} themeId={q.themeId} questionId={q.id} initial={q.content} initialPoints={q.points} />
    </AtelierShell>
  )
}

export default function EditQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-white">Chargement…</p>}>
      <Body params={params} />
    </Suspense>
  )
}
