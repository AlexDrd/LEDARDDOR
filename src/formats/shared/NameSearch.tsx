'use client'

import { useId, useRef, useState } from 'react'
import { searchBase } from '@/client/generate'
import type { MeasureScope, SearchKind, SearchResult } from '@/server/generate'

/** Délai après la dernière frappe avant de chercher. */
const DEBOUNCE_MS = 250

/**
 * Champ « Nom » qui cherche dans la base pendant qu'on tape : les suggestions s'affichent dessous (photo, nom,
 * valeur ou détail). En choisir une appelle `onPick` (l'éditeur remplit alors valeur, photo, source…).
 * On peut toujours garder un nom absent de la base : il reste tel qu'il est tapé. « déjà utilisé » : déjà dans une
 * autre question de la banque (choisissable quand même).
 */
export function NameSearch({ value, onChange, onPick, kind, scope, questionId, disabled, className, placeholder, busy }: {
  value: string
  onChange: (text: string) => void
  onPick: (result: SearchResult) => void
  kind: SearchKind
  scope?: MeasureScope
  /** Question en cours de modification : ses propres éléments ne sont pas signalés « déjà utilisés ». */
  questionId?: string
  disabled?: boolean
  className?: string
  placeholder?: string
  /** Remplissage en cours après un choix (copie de la photo). */
  busy?: boolean
}) {
  const listId = useId()
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [active, setActive] = useState(-1)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<AbortController | null>(null)

  function close() {
    if (timer.current) clearTimeout(timer.current)
    pending.current?.abort()
    setResults(null)
    setActive(-1)
  }

  function type(text: string) {
    onChange(text)
    setError(null)
    if (timer.current) clearTimeout(timer.current)
    pending.current?.abort()
    if (text.trim().length < 2) return close()
    timer.current = setTimeout(() => {
      const ctrl = new AbortController()
      pending.current = ctrl
      searchBase(kind, text.trim(), { ...scope, ...(questionId ? { questionId } : {}) }, ctrl.signal)
        .then((r) => { if (!ctrl.signal.aborted) { setResults(r); setActive(-1) } })
        .catch((e) => { if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Recherche impossible.') })
    }, DEBOUNCE_MS)
  }

  function pick(r: SearchResult) {
    close()
    onPick(r)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!results || results.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % results.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i <= 0 ? results.length - 1 : i - 1)) }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(results[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); close() }
  }

  const open = results !== null
  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={close}
        disabled={disabled}
        placeholder={placeholder ?? 'Tape pour chercher dans la base…'}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className={`${className ?? ''} w-full`}
      />
      {busy ? <p role="status" className="mt-1 text-sm text-cream/70">Remplissage depuis la base…</p> : null}
      {error ? <p role="alert" className="mt-1 text-sm text-red-300">{error}</p> : null}
      {open ? (
        <ul id={listId} role="listbox"
          className="absolute left-0 right-0 top-full z-20 mt-1 flex max-h-80 flex-col overflow-y-auto rounded-xl border border-white/15 bg-velvet p-1 shadow-2xl">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-cream/70">Rien dans la base : le nom tapé est gardé, complète le reste à la main.</li>
          ) : results.map((r, i) => [
            r.outside && !results[i - 1]?.outside ? (
              <li key="outside" role="presentation" className="mt-1 border-t border-white/10 px-3 pb-1 pt-2 text-xs text-cream/60">
                {i === 0 ? 'Rien avec cette unité. ' : ''}Ailleurs dans la base : photo et lien repris, valeur à taper
              </li>
            ) : null,
            <li key={`${r.name}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              // mousedown (pas click) : choisir avant que le champ perde le focus et ferme la liste.
              onMouseDown={(e) => { e.preventDefault(); pick(r) }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left ${i === active ? 'bg-white/15' : ''}`}>
              {r.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.image} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
              ) : null}
              <span className="min-w-0 flex-1 truncate text-base">{r.name}</span>
              {r.used ? (
                <span title="Déjà dans une autre question : la tienne ne sera plus inédite"
                  className="shrink-0 rounded-full bg-amber-300/20 px-2 py-0.5 text-xs text-amber-200">déjà utilisé</span>
              ) : null}
              <span className={`max-w-[45%] shrink-0 truncate text-sm ${r.outside ? 'text-cream/50' : 'text-gold-light'}`}>{r.detail}</span>
            </li>,
          ])}
        </ul>
      ) : null}
    </div>
  )
}
