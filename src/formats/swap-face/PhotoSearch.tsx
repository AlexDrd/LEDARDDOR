'use client'

import { useEffect, useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { fetchViaServer, googleImagesUrl, searchImages, userMessage } from '@/client/image-tools'
import { mainImageUrl, matchPhoto } from '@/client/person-search'
import type { ImageCandidate } from '@/server/wikimedia'

const PAGE = 8

export type AutoQuery = { q: string; key: number; mainImage: string | null }

/** Recherche de photos sur Wikimedia ; un clic sur une vignette récupère l'image via le serveur.
 *  Avec `autoQuery`, la recherche part seule quand `key` change, la requête est repliée, et la photo principale est ouverte. */
export function PhotoSearch({ initialQuery, onPick, disabled, onBusy, autoQuery }: { initialQuery: string; onPick: (blob: Blob, opts?: { auto?: boolean }) => void; disabled?: boolean; onBusy?: (b: boolean) => void; autoQuery?: AutoQuery }) {
  const [edited, setEdited] = useState<string | null>(null)
  const query = edited ?? initialQuery
  const [results, setResults] = useState<ImageCandidate[] | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [searching, setSearching] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showQuery, setShowQuery] = useState(false)
  const mounted = useRef(true)
  // Jetons : une réponse périmée n'écrase pas une plus récente (recherche et import séparément).
  const searchSeq = useRef(0)
  const fetchSeq = useRef(0)
  const onPickRef = useRef(onPick)
  const disabledRef = useRef(disabled)
  useEffect(() => { onPickRef.current = onPick; disabledRef.current = disabled })
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => { onBusy?.(fetching) }, [fetching, onBusy])
  const blocked = searching || fetching || !!disabled
  const collapsed = autoQuery !== undefined && !showQuery

  async function search() {
    const q = query.trim()
    if (!q || blocked) return
    const mine = ++searchSeq.current
    setSearching(true)
    setError(null)
    try {
      const found = await searchImages(q)
      if (!mounted.current || searchSeq.current !== mine) return
      setResults(found)
      setShown(PAGE)
    } catch (e) {
      if (mounted.current && searchSeq.current === mine) setError(userMessage(e, 'Recherche impossible.'))
    } finally {
      if (mounted.current && searchSeq.current === mine) setSearching(false)
    }
  }

  async function pick(c: ImageCandidate) {
    if (blocked) return
    await importUrl(c.url)
  }

  async function importUrl(url: string, auto = false) {
    const mine = ++fetchSeq.current
    setFetching(true)
    setError(null)
    try {
      const blob = await fetchViaServer(url)
      if (!mounted.current || fetchSeq.current !== mine) return
      // Photo automatique : jamais par-dessus un cadrage, un envoi ou un import en cours.
      if (auto && disabledRef.current) return
      onPickRef.current(blob, auto ? { auto: true } : undefined)
    } catch (e) {
      if (mounted.current && fetchSeq.current === mine) setError(userMessage(e, 'Import impossible.'))
    } finally {
      if (mounted.current && fetchSeq.current === mine) setFetching(false)
    }
  }

  // Recherche automatique : lancée quand `key` change (pas à l'ouverture, key = 0 ou inchangée).
  const handled = useRef(autoQuery?.key ?? 0)
  const autoRef = useRef(autoQuery)
  useEffect(() => { autoRef.current = autoQuery })
  const autoKey = autoQuery?.key ?? 0
  useEffect(() => {
    const auto = autoRef.current
    if (!auto || autoKey === handled.current) return
    handled.current = autoKey
    if (auto.q === '') {
      // Annulation (le texte a changé) : plus rien d'automatique, la requête suit à nouveau le nom.
      searchSeq.current += 1
      fetchSeq.current += 1
      setSearching(false)
      setFetching(false)
      setEdited(null)
      setError(null)
      return
    }
    void (async () => {
      const mineS = ++searchSeq.current
      fetchSeq.current += 1
      setEdited(auto.q)
      setFetching(false)
      setSearching(true)
      setError(null)
      let found: ImageCandidate[] = []
      try {
        found = await searchImages(auto.q)
        if (!mounted.current || searchSeq.current !== mineS) return
        // La photo principale de la personne choisie passe en tête (homonymes).
        const main = auto.mainImage ? matchPhoto(found, auto.mainImage) : null
        if (main) found = [main, ...found.filter((c) => c !== main)]
        setResults(found)
        setShown(PAGE)
      } catch (e) {
        if (mounted.current && searchSeq.current === mineS) setError(userMessage(e, 'Recherche impossible.'))
      } finally {
        if (mounted.current && searchSeq.current === mineS) setSearching(false)
      }
      if (!mounted.current || searchSeq.current !== mineS || !auto.mainImage) return
      const hit = matchPhoto(found, auto.mainImage)
      await importUrl(hit ? hit.url : mainImageUrl(auto.mainImage), true)
    })()
    // importUrl ne dépend que de refs et de setters stables.
  }, [autoKey])

  return (
    <div className="flex flex-col gap-3">
      {collapsed ? (
        <button type="button" onClick={() => setShowQuery(true)} className="w-fit text-sm underline">{results === null ? 'Chercher une photo' : 'Chercher une autre photo'}</button>
      ) : (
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
      )}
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
