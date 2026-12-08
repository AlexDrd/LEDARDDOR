'use client'

import { useState } from 'react'
import { requestGenerate } from '@/client/generate'
import { btn, field } from '@/components/AtelierShell'
import { PEOPLE_CATEGORIES, type PeopleCategory } from '@/data/reference/types'
import { PAIR_SETS as PAIRS, RANKING_SETS as RANKINGS } from '@/lib/generate/sets'
import type { GenerateRequest } from '@/server/generate'
import type { FormatId } from './types'

/** Formats qui savent se générer depuis la base de référence. */
export const GENERATABLE: readonly FormatId[] = ['duel', 'classement', 'comparaison', 'juste-prix']

const CATEGORY_LABELS: Record<PeopleCategory, string> = {
  cinema: 'Cinéma', musique: 'Musique', sport: 'Sport', tele: 'Télé et internet', politique: 'Politique', histoire: 'Histoire, sciences, arts', aventure: 'Explorateurs et aventuriers',
  manga: 'Manga', 'jeu-video': 'Jeux vidéo', 'dessin-anime': 'Dessins animés', autre: 'Autres',
}

/**
 * Atelier : « Générer » remplit le formulaire depuis la base de référence (rien n'est enregistré).
 * `onContent` reçoit le contenu et la demande d'origine (pour les boutons « Changer »).
 */
export function GenerateBar({ format, onContent }: { format: FormatId; onContent: (content: unknown, origin: GenerateRequest) => void }) {
  const [duelKind, setDuelKind] = useState<'visages' | 'orthographe'>('visages')
  const [cats, setCats] = useState<PeopleCategory[]>([])
  const [ranking, setRanking] = useState<(typeof RANKINGS)[number]['id']>('vitesses')
  const [pairSet, setPairSet] = useState<(typeof PAIRS)[number]['id']>('hauteurs')
  const [priceCount, setPriceCount] = useState(4)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!GENERATABLE.includes(format)) return null

  const request = (): GenerateRequest =>
    format === 'duel'
      ? duelKind === 'visages' ? { kind: 'visages', categories: cats.length ? cats : 'all' } : { kind: 'orthographe' }
      : format === 'classement' ? { kind: 'classement', set: ranking }
        : format === 'juste-prix' ? { kind: 'juste-prix', count: priceCount } : { kind: 'comparaison', set: pairSet }

  async function run() {
    setBusy(true)
    setError(null)
    const req = request()
    try {
      onContent(await requestGenerate(req), req)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Génération impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  const toggle = (c: PeopleCategory) => setCats((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]))
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4" aria-label="Générer automatiquement">
      <p className="text-sm tracking-[0.3em] text-gold-light">✨ GÉNÉRER AUTOMATIQUEMENT</p>
      {format === 'duel' ? (
        <>
          <label className="flex flex-col gap-1">Type
            <select value={duelKind} onChange={(e) => setDuelKind(e.target.value as 'visages' | 'orthographe')} className={field}>
              <option value="visages">Mémoire : 20 visages connus</option>
              <option value="orthographe">Orthographe : 20 mots, du plus simple au plus dur</option>
            </select>
          </label>
          {duelKind === 'visages' ? (
            <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
              <legend className="mb-1 text-sm text-cream/70">Catégories (aucune cochée = tout mélanger)</legend>
              {PEOPLE_CATEGORIES.filter((c) => c !== 'autre').map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={cats.includes(c)} onChange={() => toggle(c)} className="h-5 w-5 accent-[#C9A24B]" />
                  {CATEGORY_LABELS[c]}
                </label>
              ))}
            </fieldset>
          ) : null}
        </>
      ) : null}
      {format === 'classement' ? (
        <label className="flex flex-col gap-1">Sujet
          <select value={ranking} onChange={(e) => setRanking(e.target.value as typeof ranking)} className={field}>
            {RANKINGS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
      ) : null}
      {format === 'comparaison' ? (
        <label className="flex flex-col gap-1">Sujet
          <select value={pairSet} onChange={(e) => setPairSet(e.target.value as typeof pairSet)} className={field}>
            {PAIRS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </label>
      ) : null}
      {format === 'juste-prix' ? (
        <label className="flex flex-col gap-1">Nombre d&apos;objets sur le ticket
          <select value={priceCount} onChange={(e) => setPriceCount(Number(e.target.value))} className={`${field} w-28`}>
            {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      ) : null}
      <button type="button" disabled={busy} onClick={() => void run()} className={`${btn} w-fit disabled:opacity-50`}>
        {busy ? 'Génération…' : 'Générer'}
      </button>
      <p className="text-xs text-cream/60">Remplit le formulaire ci-dessous : tout reste modifiable, rien n&apos;est enregistré avant « Enregistrer ».</p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </section>
  )
}
