'use client'

import { useEffect, useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { fetchViaServer, googleImagesUrl, searchImages, userMessage } from '@/client/image-tools'
import type { ImageCandidate } from '@/server/wikimedia'

const PAGE = 8

/** Recherche de photos sur Wikimedia ; un clic sur une vignette récupère l'image via le serveur. */
export function PhotoSearch({ initialQuery, onPick, disabled, onBusy }: { initialQuery: string; onPick: (blob: Blob) => void; disabled?: boolean; onBusy?: (b: boolean) => void }) {
  const [edited, setEdited] = useState<string | null>(null)
  const query = edited ?? initialQuery
  const [results, setResults] = useState<ImageCandidate[] | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [searching, setSearching] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => { onBusy?.(fetching) }, [fetching, onBusy])
  const blocked = searching || fetching || !!disabled

  async function search() {
    const q = query.trim()
    if (!q || blocked) return
    setSearching(true)
    setError(null)
    try {
      const found = await searchImages(q)
      if (!mounted.current) return
      setResults(found)
      setShown(PAGE)
    } catch (e) {
      if (mounted.current) setError(userMessage(e, 'Recherche impossible.'))
    } finally {
      if (mounted.current) setSearching(false)
    }
  }

  async function pick(c: ImageCandidate) {
    if (blocked) return
    setFetching(true)
    setError(null)
    try {
      const blob = await fetchViaServer(c.url)
      if (!mounted.current) return
      onPick(blob)
    } catch (e) {
      if (mounted.current) setError(userMessage(e, 'Import impossible.'))
    } finally {
      if (mounted.current) setFetching(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setEdited(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search() } }}
          placeholder="Rechercher une photo"
          aria-label="Rechercher une photo"
          className={`${field} min-w-0 flex-1`}
        />
        <button type="button" disabled={blocked || !query.trim()} onClick={() => void search()} className={btn}>Chercher</button>
      </div>
      <a href={googleImagesUrl(query)} target="_blank" rel="noopener noreferrer" className="text-sm underline">Chercher sur Google Images ↗</a>
      {searching ? <p role="status" className="text-sm">Recherche…</p> : null}
      {fetching ? <p role="status" className="text-sm">Import de la photo…</p> : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      {results && results.length === 0 ? (
        <p className="text-sm text-white/70">Aucune photo trouvée sur Wikimedia. Cherche sur Google Images puis colle l&apos;image ci-dessous.</p>
      ) : null}
      {results && results.length > 0 ? (
        <>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {results.slice(0, shown).map((c) => (
              <li key={c.url}>
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => void pick(c)}
                  title={c.title}
                  className="block aspect-square w-full overflow-hidden rounded-xl bg-white/10 disabled:opacity-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.thumbUrl} alt={c.title} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
          {shown < results.length ? (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="self-center rounded-xl bg-white/15 px-4 py-2 text-sm">Plus de résultats</button>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
