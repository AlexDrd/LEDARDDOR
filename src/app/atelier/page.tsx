import Link from 'next/link'
import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { countGamesByQuiz, listQuizzes, listThemes, themeStats, type ThemeStats } from '@/server/atelier'
import { AtelierShell } from '@/components/AtelierShell'
import { CreateForm } from '@/components/CreateForm'
import { DeleteListButton } from '@/components/DeleteListButton'
import { createQuiz, createTheme, deleteQuiz, deleteTheme } from './actions'

const row = 'flex min-h-14 items-center rounded-2xl bg-white/10 px-5 py-3 active:bg-white/20'

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Fin de ligne d'un thème : trois compteurs alignés (total, utilisées, restantes), les restantes mises en avant. */
function ThemeCounts({ stats }: { stats: ThemeStats }) {
  const left = stats.total - stats.used
  const cell = 'flex w-14 flex-col items-end leading-tight sm:w-16'
  const caption = 'text-[0.65rem] uppercase tracking-wider text-cream/45'
  return (
    <span className="flex shrink-0 items-center gap-2 tabular-nums sm:gap-3"
      aria-label={`${plural(stats.total, 'question')}, ${plural(stats.used, 'utilisée')}, ${plural(left, 'restante')}`}>
      <span className={cell}><span className="text-base text-cream/80">{stats.total}</span><span className={caption}>total</span></span>
      <span className={cell}><span className="text-base text-cream/55">{stats.used}</span><span className={caption}>utilisées</span></span>
      <span className={`${cell} rounded-lg px-1.5 py-0.5 ${left === 0 ? 'bg-red-500/20' : 'bg-gold/15'}`}>
        <span className={`text-base font-bold ${left === 0 ? 'text-red-300' : 'text-gold-light'}`}>{left}</span>
        <span className={caption}>restantes</span>
      </span>
    </span>
  )
}

function themeConfirm(name: string, questions: number): string {
  return questions === 0
    ? `Supprimer le thème « ${name} » (il est vide) ?`
    : `Supprimer le thème « ${name} » et ses ${plural(questions, 'question')} ? Elles seront aussi retirées des quiz.`
}

function quizConfirm(title: string, games?: { total: number; open: number }): string {
  if (!games?.total) return `Supprimer le quiz « ${title} » ? Ses questions restent dans leurs thèmes.`
  const open = games.open ? ` Attention : ${plural(games.open, 'partie')} pas terminée${games.open > 1 ? 's' : ''} s'arrêtera${games.open > 1 ? 'ont' : ''}.` : ''
  return `Supprimer le quiz « ${title} » et ${games.total > 1 ? `les ${games.total} parties jouées` : 'la partie jouée'} avec ? Ses questions restent dans leurs thèmes.${open}`
}

async function Lists() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const db = getSupabaseAdmin()
  const [themes, quizzes, stats, games] = await Promise.all([listThemes(db), listQuizzes(db), themeStats(db), countGamesByQuiz(db)])
  const empty: ThemeStats = { total: 0, used: 0 }
  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Thèmes</h2>
        <ul className="flex flex-col gap-2">
          {themes.map((t) => (
            <li key={t.id} className="flex items-center gap-2">
              <Link href={`/atelier/themes/${t.id}`} className={`${row} min-w-0 flex-1 justify-between gap-3`}>
                <span className="truncate">{t.name}</span>
                <ThemeCounts stats={stats[t.id] ?? empty} />
              </Link>
              <DeleteListButton id={t.id} label={`Supprimer le thème ${t.name}`} confirmText={themeConfirm(t.name, stats[t.id]?.total ?? 0)} action={deleteTheme} />
            </li>
          ))}
          {themes.length === 0 ? <li className="text-cream/70">Aucun thème pour l&apos;instant.</li> : null}
        </ul>
        <CreateForm label="Nouveau thème" action={createTheme} hrefPrefix="/atelier/themes" />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Quiz</h2>
        <ul className="flex flex-col gap-2">
          {quizzes.map((q) => (
            <li key={q.id} className="flex items-center gap-2">
              <Link href={`/atelier/quiz/${q.id}`} className={`${row} min-w-0 flex-1`}>
                <span className="truncate">{q.title}</span>
              </Link>
              <DeleteListButton id={q.id} label={`Supprimer le quiz ${q.title}`} confirmText={quizConfirm(q.title, games[q.id])} action={deleteQuiz} />
            </li>
          ))}
          {quizzes.length === 0 ? <li className="text-cream/70">Aucun quiz pour l&apos;instant.</li> : null}
        </ul>
        <CreateForm label="Nouveau quiz" action={createQuiz} hrefPrefix="/atelier/quiz" />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Ambiance</h2>
        <Link href="/atelier/roue" className={`${row} justify-between gap-3`}>
          <span>🎡 La roue des jokers (cases, photos, points, textes)</span>
          <span aria-hidden>›</span>
        </Link>
        <Link href="/atelier/ambiance" className={`${row} justify-between gap-3`}>
          <span>🔊 Sons, images et réactions de la soirée</span>
          <span aria-hidden>›</span>
        </Link>
        <Link href="/atelier/arrivee" className={`${row} justify-between gap-3`}>
          <span>🐵 Essayer l’arrivée d’un joueur (pseudo et emoji)</span>
          <span aria-hidden>›</span>
        </Link>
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
