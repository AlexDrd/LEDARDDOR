'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { groupQuestions, type ThemeQuestionItem, type UsageFilter } from '@/formats/question-groups'
import type { FormatId } from '@/formats/types'
import { DeleteQuestionButton } from './DeleteQuestionButton'
import { PREVIEW_WINDOW } from '@/client/preview-controls'

/** Questions montrées d'emblée par jeu ; le reste s'affiche à la demande. */
const PAGE = 25

const FILTERS: { id: UsageFilter; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'unused', label: 'Jamais utilisées' },
  { id: 'used', label: 'Déjà utilisées' },
]

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Liste des questions d'un thème, rangée par jeu : blocs repliables, filtre d'usage, recherche, lignes compactes. */
export function ThemeQuestions({ themeId, items, formats }: {
  themeId: string
  items: ThemeQuestionItem[]
  formats: { id: FormatId; label: string }[]
}) {
  const [filter, setFilter] = useState<UsageFilter>('all')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState<Partial<Record<FormatId, number>>>({})
  const groups = useMemo(() => groupQuestions(items, formats, filter, query), [items, formats, filter, query])
  const filtering = filter !== 'all' || query.trim() !== ''
  // Un seul jeu, ou une recherche en cours : tout est déplié. Sinon, les blocs commencent repliés.
  const openAll = groups.length === 1 || filtering

  if (items.length === 0) return <p className="text-cream/70">Aucune question dans ce thème.</p>

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher (pays, nom, quiz…)"
          aria-label="Chercher une question" className="min-w-0 flex-1 rounded-xl bg-bordeaux px-3 py-2 text-cream" />
        <div role="group" aria-label="Filtrer" className="flex gap-1 rounded-xl bg-white/5 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={`rounded-lg px-3 py-1 text-sm ${filter === f.id ? 'bg-gold font-bold text-velvet' : 'text-cream/80'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {groups.map((g) => {
        const limit = shown[g.format] ?? PAGE
        const visible = g.items.slice(0, limit)
        return (
          <details key={`${g.format}:${openAll}`} open={openAll} className="group rounded-2xl bg-white/5">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 hover:bg-white/5">
              <span className="text-cream/50 transition-transform group-open:rotate-90">▸</span>
              <span className="font-bold">{g.label}</span>
              <span className="text-sm text-cream/60">
                {plural(g.total, 'question')} · <span className="text-gold-light">{plural(g.unused, 'inédite')}</span>
                {filtering ? ` · ${g.items.length} affichée${g.items.length > 1 ? 's' : ''}` : ''}
              </span>
              <Link href={`/atelier/questions/new?theme=${themeId}&format=${g.format}`}
                className="ml-auto rounded-lg px-2 py-1 text-sm text-gold-light hover:bg-white/10">+ Nouvelle</Link>
            </summary>
            {visible.length > 0 ? (
              <ul className="flex flex-col px-2 pb-2">
                {visible.map((q) => (
                  <li key={q.id} className="flex items-center gap-2 rounded-lg px-2 hover:bg-white/5">
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${q.usedIn.length ? 'bg-cream/25' : 'bg-gold'}`} />
                    <Link href={`/atelier/questions/${q.id}`} className="flex min-w-0 flex-1 items-baseline gap-2 py-1.5"
                      title={q.usedIn.length ? `Déjà dans : ${q.usedIn.join(', ')}` : 'Jamais utilisée'}>
                      <span className="truncate">{q.summary}</span>
                      <span className="shrink-0 text-xs text-cream/50">{q.points} pt</span>
                      {q.usedIn.length ? (
                        <span className="ml-auto shrink-0 truncate text-xs text-cream/45 max-sm:hidden">dans {q.usedIn.join(', ')}</span>
                      ) : null}
                    </Link>
                    <a href={`/atelier/apercu?question=${q.id}`} target={PREVIEW_WINDOW} title="Tester à l'écran (aperçu télé, sans créer de quiz)"
                      aria-label={`Tester à l'écran : ${q.summary}`}
                      className="shrink-0 rounded-lg px-2 py-1 text-sm text-gold-light hover:bg-white/10">▶</a>
                    <DeleteQuestionButton id={q.id} compact />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-3 text-sm text-cream/50">Aucune question ne correspond.</p>
            )}
            {g.items.length > limit ? (
              <button type="button" onClick={() => setShown((s) => ({ ...s, [g.format]: limit + PAGE * 4 }))}
                className="mx-4 mb-3 rounded-lg bg-white/10 px-3 py-1 text-sm">
                Voir {Math.min(PAGE * 4, g.items.length - limit)} de plus ({g.items.length - limit} restantes)
              </button>
            ) : null}
          </details>
        )
      })}
    </section>
  )
}
