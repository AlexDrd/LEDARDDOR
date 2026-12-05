import Link from 'next/link'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { listQuizzes, listThemes } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { CreateForm } from '@/components/CreateForm'
import { createQuiz, createTheme } from './actions'

const row = 'flex min-h-14 items-center rounded-2xl bg-white/10 px-5 py-3 active:bg-white/20'

async function Lists() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const db = getSupabaseAdmin()
  const [themes, quizzes] = await Promise.all([listThemes(db), listQuizzes(db)])
  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Thèmes</h2>
        <ul className="flex flex-col gap-2">
          {themes.map((t) => <li key={t.id}><Link href={`/atelier/themes/${t.id}`} className={row}>{t.name}</Link></li>)}
          {themes.length === 0 ? <li className="text-cream/70">Aucun thème pour l&apos;instant.</li> : null}
        </ul>
        <CreateForm label="Nouveau thème" action={createTheme} hrefPrefix="/atelier/themes" />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Quiz</h2>
        <ul className="flex flex-col gap-2">
          {quizzes.map((q) => <li key={q.id}><Link href={`/atelier/quiz/${q.id}`} className={row}>{q.title}</Link></li>)}
          {quizzes.length === 0 ? <li className="text-cream/70">Aucun quiz pour l&apos;instant.</li> : null}
        </ul>
        <CreateForm label="Nouveau quiz" action={createQuiz} hrefPrefix="/atelier/quiz" />
      </section>
    </>
  )
}

export default function AtelierPage() {
  return (
    <AtelierShell title="Atelier">
      <Lists />
    </AtelierShell>
  )
}
