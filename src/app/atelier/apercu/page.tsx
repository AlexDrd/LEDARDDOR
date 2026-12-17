import { Suspense } from 'react'
import { z } from 'zod'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getQuestion } from '@/server/atelier'
import { isFormatId } from '@/formats/registry'
import { PreviewPlayer } from './preview-player'

type SearchParams = Promise<{ question?: string | string[] }>

/**
 * Aperçu télé d'une question, sans créer de quiz : `?question=<id>` pour une question enregistrée ;
 * sans paramètre, le brouillon envoyé par le bouton « Tester à l'écran » de l'éditeur.
 */
async function Body({ searchParams }: { searchParams: SearchParams }) {
  await connection()
  await requireHost()
  const raw = (await searchParams).question
  const id = Array.isArray(raw) ? raw[0] : raw
  if (!id) return <PreviewPlayer />
  if (!z.string().uuid().safeParse(id).success) notFound()
  const q = await getQuestion(getSupabaseAdmin(), id)
  if (!q || !isFormatId(q.format)) notFound()
  return <PreviewPlayer key={id} question={{ format: q.format, content: q.content, points: q.points }} />
}

export default function PreviewPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-velvet text-3xl text-cream">Chargement…</main>}>
      <Body searchParams={searchParams} />
    </Suspense>
  )
}
