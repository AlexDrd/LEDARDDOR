import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getTheme } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { getFormat, isFormatId } from '@/formats/registry'
import { FormatEditor } from '@/formats/ui'
import { safeReturnTo } from '@/client/quiz-draft'

type SP = Promise<{ theme?: string; format?: string | string[]; retour?: string | string[] }>

async function Body({ searchParams }: { searchParams: SP }) {
  await connection()
  await requireHost()
  const { theme: themeId, format: rawFormat, retour } = await searchParams
  const format = rawFormat ?? 'swap-face'
  if (typeof format !== 'string' || !isFormatId(format)) notFound()
  const theme = themeId ? await getTheme(getSupabaseAdmin(), themeId) : null
  if (!theme) notFound()
  // Créée depuis l'éditeur d'un quiz : on y revient, et elle s'y ajoute.
  const returnTo = safeReturnTo(Array.isArray(retour) ? retour[0] : retour)
  const back = returnTo ? { href: returnTo, label: 'Retour au quiz' } : { href: `/atelier/themes/${theme.id}`, label: theme.name }
  return (
    <AtelierShell title={`Nouvelle question ${getFormat(format).label}`} back={back}>
      <FormatEditor format={format} themeId={theme.id} returnTo={returnTo} />
    </AtelierShell>
  )
}

export default function NewQuestionPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="p-6 text-cream">Chargement…</p>}>
      <Body searchParams={searchParams} />
    </Suspense>
  )
}
