'use client'

import { useState } from 'react'
import { requestGenerate, requestReserve } from '@/client/generate'
import { btn, field } from '@/components/AtelierShell'
import { PEOPLE_CATEGORIES, PEOPLE_CATEGORY_LABELS as CATEGORY_LABELS, type PeopleCategory } from '@/data/reference/types'
import { CALC_LEVELS, type CalcLevel } from '@/lib/generate/calculs'
import { PAIR_SETS as PAIRS, RANKING_SETS as RANKINGS, SPREADS } from '@/lib/generate/sets'
import type { GenerateRequest, ReserveRequest } from '@/server/generate'
import type { FormatId } from './types'

/** Formats qui savent se générer depuis la base de référence. */
export const GENERATABLE: readonly FormatId[] = ['duel', 'classement', 'comparaison', 'juste-prix']
/** Formats qu'on peut créer en série dans un thème (« Remplir la réserve »). */
export const RESERVABLE: readonly FormatId[] = ['drapeaux', 'raciste', 'juste-prix', 'classement', 'comparaison', 'duel']
/** De 1 à 10 question par question, puis de grandes fournées (au plus RESERVE_MAX = 20). */
const RESERVE_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20]
const questions = (n: number) => `${n} question${n > 1 ? 's' : ''}`

/**
 * Atelier : « Générer » remplit le formulaire depuis la base de référence (rien n'est enregistré).
 * `onContent` reçoit le contenu et la demande d'origine (pour les boutons « Changer »).
 * Avec `reserve` (page d'un thème), les mêmes réglages créent et enregistrent plusieurs questions d'un coup.
 */
export function GenerateBar({ format, onContent, reserve }: {
  format: FormatId
  onContent?: (content: unknown, origin: GenerateRequest) => void
  reserve?: { themeId: string; onDone: (result: { created: number; stopped?: string }) => void }
}) {
  const [duelKind, setDuelKind] = useState<'visages' | 'orthographe' | 'calcul'>('visages')
  const [calcLevels, setCalcLevels] = useState<CalcLevel[]>([])
  const [cats, setCats] = useState<PeopleCategory[]>([])
  const [ranking, setRanking] = useState<(typeof RANKINGS)[number]['id']>('poids-wtf')
  const [spread, setSpread] = useState<(typeof SPREADS)[number]['id']>('surprise')
  const [pairSet, setPairSet] = useState<(typeof PAIRS)[number]['id']>('poids-wtf')
  const [priceCount, setPriceCount] = useState(4)
  const [count, setCount] = useState(10)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!(reserve ? RESERVABLE : GENERATABLE).includes(format)) return null

  const request = (): GenerateRequest =>
    format === 'duel'
      ? duelKind === 'visages' ? { kind: 'visages', categories: cats.length ? cats : 'all' }
        : duelKind === 'calcul' ? { kind: 'calcul', ...(calcLevels.length ? { levels: calcLevels } : {}) } : { kind: 'orthographe' }
      : format === 'classement' ? { kind: 'classement', set: ranking, spread }
        : format === 'juste-prix' ? { kind: 'juste-prix', count: priceCount } : { kind: 'comparaison', set: pairSet }

  async function run() {
    setBusy(true)
    setError(null)
    try {
      if (reserve) {
        const req: ReserveRequest = format === 'drapeaux' || format === 'raciste' ? { kind: format } : request()
        reserve.onDone(await requestReserve({ themeId: reserve.themeId, count, request: req }))
        return
      }
      const req = request()
      onContent?.(await requestGenerate(req), req)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Génération impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  const toggle = (c: PeopleCategory) => setCats((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]))
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4" aria-label="Générer automatiquement">
      {reserve ? null : <p className="text-sm tracking-[0.3em] text-gold-light">✨ GÉNÉRER AUTOMATIQUEMENT</p>}
      {format === 'duel' ? (
        <>
          <label className="flex flex-col gap-1">Type
            <select value={duelKind} onChange={(e) => setDuelKind(e.target.value as typeof duelKind)} className={field}>
              <option value="visages">Mémoire : 20 visages connus</option>
              <option value="orthographe">Orthographe : 20 mots, du plus simple au plus dur</option>
              <option value="calcul">Calcul mental : 20 calculs, du plus simple au plus dur</option>
            </select>
          </label>
          {duelKind === 'calcul' ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm text-cream/70">Catégories (aucune cochée = toutes, en crescendo ; résultat toujours entre 0 et 5 000)</legend>
              {CALC_LEVELS.map((l) => (
                <label key={l.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={calcLevels.includes(l.id)} className="h-5 w-5 accent-[#C9A24B]"
                    onChange={() => setCalcLevels((xs) => (xs.includes(l.id) ? xs.filter((x) => x !== l.id) : [...xs, l.id]))} />
                  {l.label}
                </label>
              ))}
            </fieldset>
          ) : null}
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
      {format === 'classement' ? (
        <label className="flex flex-col gap-1">Écarts entre les valeurs
          <select value={spread} onChange={(e) => setSpread(e.target.value as typeof spread)} className={field}>
            {SPREADS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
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
      {reserve ? (
        <label className="flex flex-col gap-1">Nombre de questions à créer
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={`${field} w-28`}>
            {RESERVE_COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      ) : null}
      <button type="button" disabled={busy} onClick={() => void run()} className={`${btn} w-fit disabled:opacity-50`}>
        {busy ? (reserve ? `Création de ${questions(count)}… (patience, les images se copient)` : 'Génération…') : reserve ? `Créer ${questions(count)}` : 'Générer'}
      </button>
      <p className="text-xs text-cream/60">
        {reserve
          ? 'Questions inédites (rien de ce qui est déjà dans tes thèmes), enregistrées directement : tu pourras les modifier une par une ensuite.'
          : 'Remplit le formulaire ci-dessous : tout reste modifiable, rien n’est enregistré avant « Enregistrer ».'}
      </p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </section>
  )
}
