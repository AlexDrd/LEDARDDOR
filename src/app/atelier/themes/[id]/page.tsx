import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getTheme, listQuestions } from '@/server/atelier'
import { AtelierShell, btn } from '@/components/AtelierShell'
import { FORMATS, getFormat } from '@/formats/registry'
import { DeleteQuestionButton } from '@/components/DeleteQuestionButton'

function questionLabel(q: { format: string; content: unknown }): string {
  try {
    const f = getFormat(q.format as never)
    return `${f.label} : ${f.summary(q.content as never)}`
  } catch {
    return 'Question'
  }
}

async function ThemeBody({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const theme = await getTheme(db, id)
  if (!theme) notFound()
  const questions = await listQuestions(db, id)
  return (
    <AtelierShell title={theme.name} back={{ href: '/atelier', label: 'Atelier' }}>
      <ul className="flex flex-col gap-2">
        {questions.map((q) => (
          <li key={q.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-5 py-3">
            <Link href={`/atelier/questions/${q.id}`} className="flex-1">
              {questionLabel(q)} <span className="text-white/60">({q.points} pt)</span>
            </Link>
            <DeleteQuestionButton id={q.id} />
          </li>
        ))}
        {questions.length === 0 ? <li className="text-white/70">Aucune question dans ce thème.</li> : null}
      </ul>
      <div className="flex flex-wrap gap-3">
        {FORMATS.map((f) => (
          <Link key={f.id} href={`/atelier/questions/new?theme=${id}&format=${f.id}`} className={`${btn} inline-flex items-center self-start`}>
            Nouvelle question {f.label}
          </Link>
        ))}
      </div>
    </AtelierShell>
  )
}

export default function ThemePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-white">Chargement…</p>}>
      <ThemeBody params={params} />
    </Suspense>
  )
}
