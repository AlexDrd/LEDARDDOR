import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { getTheme, listQuestions, questionUsage } from '@/server/atelier'
import { AtelierShell, btn } from '@/components/AtelierShell'
import { FORMATS, questionSummary, themeFormats } from '@/formats/registry'
import { ThemeQuestions } from '@/components/ThemeQuestions'
import { ReservePanel } from '@/components/ReservePanel'

async function ThemeBody({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  await requireHost()
  const { id } = await params
  const db = getSupabaseAdmin()
  const theme = await getTheme(db, id)
  if (!theme) notFound()
  const [questions, usage] = await Promise.all([listQuestions(db, id), questionUsage(db)])
  const unused = questions.filter((q) => !usage[q.id]).length
  // Thème au nom d'un jeu (« Juste prix ») ou « SURPRISE DU CHEF » : on n'y crée que ces jeux-là.
  const only = themeFormats(theme.name)
  const formats = only ?? FORMATS
  const items = questions.map((q) => ({
    id: q.id, format: q.format, summary: questionSummary(q), points: q.points,
    usedIn: (usage[q.id] ?? []).map((z) => z.title),
  }))
  // L'ordre des blocs suit celui des jeux ; un jeu présent dans le thème mais exclu par le nom reste listé.
  const order = FORMATS.map((f) => ({ id: f.id, label: f.label }))
  return (
    <AtelierShell title={theme.name} back={{ href: '/atelier', label: 'Atelier' }}>
      {questions.length > 0 ? (
        <p className="text-cream/70">{questions.length} question{questions.length > 1 ? 's' : ''}, dont {unused} jamais utilisée{unused > 1 ? 's' : ''} dans un quiz.</p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {formats.map((f) => (
          <Link key={f.id} href={`/atelier/questions/new?theme=${id}&format=${f.id}`} className={`${btn} inline-flex items-center`}>
            Nouvelle question {f.label}
          </Link>
        ))}
      </div>
      {only ? <p className="text-sm text-cream/60">{only.length > 1 ? 'Thème réservé aux jeux' : 'Thème réservé au jeu'} {only.map((f) => `« ${f.label} »`).join(' et ')} (d&apos;après son nom).</p> : null}
      <ReservePanel themeId={id} formats={formats.map((f) => ({ id: f.id, label: f.label }))} />
      <ThemeQuestions themeId={id} items={items} formats={order} />
    </AtelierShell>
  )
}

export default function ThemePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-cream">Chargement…</p>}>
      <ThemeBody params={params} />
    </Suspense>
  )
}
