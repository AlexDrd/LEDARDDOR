import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getTheme } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { EditorForm } from '@/formats/swap-face/EditorForm'

async function Body({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  await connection()
  await requireHost()
  const { theme: themeId } = await searchParams
  const theme = themeId ? await getTheme(getSupabaseAdmin(), themeId) : null
  if (!theme) notFound()
  return (
    <AtelierShell title="Nouvelle question Swap Face" back={{ href: `/atelier/themes/${theme.id}`, label: theme.name }}>
      <EditorForm themeId={theme.id} />
    </AtelierShell>
  )
}

export default function NewQuestionPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-white">Chargement…</p>}>
      <Body searchParams={searchParams} />
    </Suspense>
  )
}
