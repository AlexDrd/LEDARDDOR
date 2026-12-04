import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getTheme } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { getFormat, isFormatId } from '@/formats/registry'
import { FORMAT_UI } from '@/formats/ui'

type SP = Promise<{ theme?: string; format?: string | string[] }>

async function Body({ searchParams }: { searchParams: SP }) {
  await connection()
  await requireHost()
  const { theme: themeId, format: rawFormat } = await searchParams
  const format = rawFormat ?? 'swap-face'
  if (typeof format !== 'string' || !isFormatId(format)) notFound()
  const theme = themeId ? await getTheme(getSupabaseAdmin(), themeId) : null
  if (!theme) notFound()
  const { EditorForm } = FORMAT_UI[format]
  return (
    <AtelierShell title={`Nouvelle question ${getFormat(format).label}`} back={{ href: `/atelier/themes/${theme.id}`, label: theme.name }}>
      <EditorForm themeId={theme.id} />
    </AtelierShell>
  )
}

export default function NewQuestionPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="p-6 text-white">Chargement…</p>}>
      <Body searchParams={searchParams} />
    </Suspense>
  )
}
