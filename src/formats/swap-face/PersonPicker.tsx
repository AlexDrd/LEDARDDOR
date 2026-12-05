'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { field } from '@/components/AtelierShell'
import { searchPeople, userMessage } from '@/client/image-tools'
import { wrapIndex } from '@/client/person-search'
import type { PersonCandidate } from '@/server/people'

const DELAY = 400
const MIN_CHARS = 2
const MAX_CHARS = 100

/** Champ unique « Personne » : propose des personnes (Wikipédia) pendant la frappe. Le texte libre reste utilisable. */
export function PersonPicker({ label, value, onText, onChoose }: {
  label: string
  value: string
  onText: (text: string) => void
  onChoose: (c: PersonCandidate) => void
}) {
  const id = useId()
  const listId = `${id}-list`
  const optionId = (i: number) => `${id}-opt-${i}`
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Jeton : une réponse périmée (ou arrivée après un choix) est ignorée.
  const token = useRef(0)
  const [items, setItems] = useState<PersonCandidate[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [active, setActive] = useState(-1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => {
    token.current += 1
    if (timer.current) clearTimeout(timer.current)
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  function cancel() {
    token.current += 1
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  async function run(q: string, mine: number) {
    try {
      const found = await searchPeople(q)
      if (token.current !== mine) return
      setItems(found.slice(0, 8))
      setActive(-1)
      setSearched(true)
      setError(null)
    } catch (e) {
      if (token.current !== mine) return
      setItems([])
      setSearched(false)
      setError(userMessage(e, 'Recherche impossible, tu peux taper le nom à la main.'))
    } finally {
      if (token.current === mine) setLoading(false)
    }
  }

  function typed(text: string) {
    onText(text)
    cancel()
    const q = text.trim()
    if (q.length < MIN_CHARS || q.length > MAX_CHARS) {
      setItems([])
      setOpen(false)
      setLoading(false)
      setSearched(false)
      setError(null)
      return
    }
    const mine = token.current
    setOpen(true)
    setLoading(true)
    setError(null)
    timer.current = setTimeout(() => { void run(q, mine) }, DELAY)
  }

  function choose(c: PersonCandidate) {
    cancel()
    setOpen(false)
    setLoading(false)
    setError(null)
    onChoose(c)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) return
      e.preventDefault()
      if (!open) setOpen(true)
      setActive((a) => wrapIndex(a, e.key === 'ArrowDown' ? 1 : -1, items.length))
    } else if (e.key === 'Enter' && open) {
      // Liste ouverte : Entrée choisit (ou ne fait rien), sans valider tout le formulaire.
      e.preventDefault()
      if (active >= 0 && items[active]) choose(items[active])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      setOpen(false)
    }
  }

  const showPanel = open && (loading || items.length > 0 || searched)
  return (
    <div ref={box} className="relative flex flex-col gap-1">
      <label htmlFor={`${id}-input`}>{label}</label>
      <input
        id={`${id}-input`}
        role="combobox"
        aria-expanded={showPanel && items.length > 0}
        aria-controls={showPanel && items.length > 0 ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => typed(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        onFocus={() => { if (items.length > 0) setOpen(true) }}
        className={field}
        placeholder="Ex. Mimie Mathy"
      />
      {showPanel ? (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-[50vh] overflow-y-auto rounded-2xl bg-slate-900 p-1 shadow-xl ring-1 ring-white/20">
          {loading ? <p className="px-3 py-2 text-sm">Recherche…</p> : null}
          {!loading && searched && items.length === 0 ? <p className="px-3 py-2 text-sm text-cream/70">Aucune personne trouvée</p> : null}
          <ul id={listId} role="listbox" aria-label={`Personnes proposées pour ${label}`} className={items.length > 0 ? 'flex flex-col' : 'hidden'}>
            {items.map((c, i) => (
              <li
                key={`${c.title}-${i}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                // mousedown : garde le focus dans le champ, le clic choisit ensuite.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(c)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 ${i === active ? 'bg-white/20' : ''}`}
              >
                {c.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.thumbUrl} alt="" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-lg object-cover" />
                ) : <span className="size-10 shrink-0 rounded-lg bg-white/10" aria-hidden="true" />}
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{c.title}</span>
                  {c.description ? <span className="truncate text-sm text-cream/70">{c.description}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p aria-live="polite" className="sr-only">{showPanel ? (loading ? 'Recherche…' : items.length > 0 ? `${items.length} personne${items.length > 1 ? 's' : ''} proposée${items.length > 1 ? 's' : ''}` : searched ? 'Aucune personne trouvée' : '') : ''}</p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
