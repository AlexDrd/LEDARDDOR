'use client'

import { useState } from 'react'
import { requestSwapPairs } from '@/client/generate'
import { btn, field } from '@/components/AtelierShell'
import { PEOPLE_CATEGORY_LABELS } from '@/data/reference/types'
import { SWAP_CATEGORIES, type SwapCategory, type SwapPerson } from '@/lib/generate/swap-pairs'
import { deriveSwappedNames } from './definition'

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

/** Swap Face : propose des duos de célébrités (même famille) ; « Choisir » remplit les personnes A et B. */
export function SwapPairs({ questionId, onChoose }: {
  questionId?: string
  onChoose: (a: SwapPerson, b: SwapPerson) => void
}) {
  const [category, setCategory] = useState<SwapCategory | 'all'>('all')
  const [pairs, setPairs] = useState<[SwapPerson, SwapPerson][] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function propose() {
    setBusy(true)
    setError(null)
    try {
      const found = await requestSwapPairs({ categories: category === 'all' ? 'all' : [category], ...(questionId ? { questionId } : {}) })
      setPairs(found)
      if (found.length === 0) setError('Aucun duo inédit dans cette famille.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Proposition impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4" aria-label="Proposer des duos">
      <p className="text-sm tracking-[0.3em] text-gold-light">✨ PROPOSER DES DUOS</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">Famille
          <select value={category} onChange={(e) => setCategory(e.target.value as SwapCategory | 'all')} className={field}>
            <option value="all">Toutes</option>
            {SWAP_CATEGORIES.map((c) => <option key={c} value={c}>{PEOPLE_CATEGORY_LABELS[c]}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy} onClick={() => void propose()} className={`${btn} disabled:opacity-50`}>
          {busy ? 'Recherche…' : pairs ? '↻ Autres duos' : 'Proposer des duos'}
        </button>
      </div>
      {pairs && pairs.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {pairs.map(([a, b]) => {
            const [sa, sb] = deriveSwappedNames(a, b)
            return (
              <li key={`${a.name}|${b.name}`} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 p-2">
                {[a, b].map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.name} src={p.image} alt={p.name} loading="lazy" referrerPolicy="no-referrer"
                    className="size-12 shrink-0 rounded-xl object-cover object-[50%_15%]" />
                ))}
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-bold">{a.name} × {b.name}</p>
                  <p className="text-cream/70">{sa} · {sb}</p>
                </div>
                <button type="button" className={small} onClick={() => onChoose(a, b)}>Choisir</button>
              </li>
            )
          })}
        </ul>
      ) : null}
      <p className="text-xs text-cream/60">
        Deux célébrités de la même famille, jamais déjà dans un autre Swap Face. « Choisir » remplit A et B et ouvre leur photo :
        il reste à cadrer, puis à faire l&apos;échange dans Remaker.
      </p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </section>
  )
}
