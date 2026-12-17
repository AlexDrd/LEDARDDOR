'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { requestReplace } from '@/client/generate'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { formatNumber, parseNumber } from '../comparaison/parse-number'
import { validateQuestionContent } from '../registry'
import { ItemPhoto } from '../shared/ItemPhoto'
import { NameSearch } from '../shared/NameSearch'
import type { SearchResult } from '@/server/generate'
import { normalizeAnswer } from '@/lib/matching'
import type { EditorProps } from '../types'
import type { ClassementContent, ClassementItem } from './definition'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'
import { InvertDirection } from '../shared/InvertDirection'
import { invertPrompt } from '@/lib/invert-prompt'

/**
 * `busy` : envoi de l'image ; `fetching` : récupération en cours (recherche Wikimedia, lien ou base).
 * `from` : nom de l'élément dont viennent valeur, lien et photo ; si le nom tapé s'en écarte, on prévient.
 */
interface ItemState {
  id: string; name: string; image: string; valueText: string; source: string; anecdote: string
  busy: boolean; fetching: boolean; error: string | null; from?: string; hint?: string
}

const MIN_ITEMS = 4
const MAX_ITEMS = 10
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** Identifiant de 6 caractères [a-z0-9], absent de `taken`. */
function newId(taken: string[]): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6))
    const id = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
    if (!taken.includes(id)) return id
  }
}
const emptyItem = (taken: string[]): ItemState => ({
  id: newId(taken), name: '', image: '', valueText: '', source: '', anecdote: '', busy: false, fetching: false, error: null,
})
const fromItem = (it: ClassementItem): ItemState => ({
  id: it.id, name: it.name, image: it.image, valueText: formatNumber(it.value), source: it.source,
  anecdote: it.anecdote ?? '', busy: false, fetching: false, error: null, from: it.name,
})
const toItem = (s: ItemState): ClassementItem => ({
  id: s.id, name: s.name.trim(), image: s.image, value: parseNumber(s.valueText) ?? 0, source: s.source.trim(),
  ...(s.anecdote.trim() ? { anecdote: s.anecdote.trim() } : {}),
})
function initialItems(initial?: ClassementContent): ItemState[] {
  if (initial?.items.length) return initial.items.map(fromItem)
  const out: ItemState[] = []
  while (out.length < MIN_ITEMS) out.push(emptyItem(out.map((i) => i.id)))
  return out
}

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo, origin }: EditorProps<ClassementContent>) {
  const router = useRouter()
  const [prompt, setPrompt] = useState(initial?.prompt ?? '')
  const [direction, setDirection] = useState<'asc' | 'desc'>(initial?.direction ?? 'asc')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [secondsText, setSecondsText] = useState(String(initial?.seconds ?? 60))
  const [items, setItems] = useState<ItemState[]>(() => initialItems(initial))
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  // Aussi verrou des « ↻ Changer » : un seul remplacement à la fois (deux tirages simultanés s'ignoreraient).
  const anyBusy = items.some((it) => it.busy || it.fetching)
  const content: ClassementContent = {
    prompt: prompt.trim(), direction, unit: unit.trim(), seconds: Number(secondsText.trim()),
    items: items.map(toItem),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  /** Sens inversé : consigne réécrite (du plus bas au plus haut ↔ du plus haut au plus bas), éléments saisis retournés. */
  function invert(): boolean {
    setDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    setItems((xs) => [...xs].reverse())
    const next = invertPrompt(prompt)
    if (next) setPrompt(next)
    return next !== null
  }
  /** Modifie un élément par son identifiant stable (jamais par index : sûr pendant un envoi). */
  function patch(id: string, change: Partial<ItemState>) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...change } : x)))
  }
  // Jeu d'origine connu juste après « Générer » ; sinon (question rouverte, réserve) on cherche par unité.
  const rankingSet = origin?.kind === 'classement' ? origin.set : undefined
  const scope = { rankingSet, unit: unit.trim() || undefined }
  const canReplace = rankingSet !== undefined || unit.trim() !== ''

  /** Élément choisi dans les suggestions du nom : valeur, lien, anecdote et photo viennent de la base. */
  async function pickItem(id: string, r: SearchResult) {
    patch(id, { name: r.name, fetching: true, error: null, hint: undefined })
    try {
      const item = await requestReplace({ kind: 'mesure', pick: r.name, ...scope, ...(r.outside ? { outside: true } : {}) })
      if (!('value' in item) || !('source' in item)) throw new Error('Élément introuvable dans la base.')
      if (r.outside) {
        // Autre unité (un personnage n'a qu'une taille) : photo et lien seulement, la valeur est à taper.
        return patch(id, { name: item.name, image: item.image, valueText: '', source: item.source, anecdote: '', fetching: false, from: undefined,
          hint: `La base n'a pas de valeur en ${unit.trim() || 'cette unité'} pour cet élément (seulement ${r.detail}) : tape-la.` })
      }
      patch(id, {
        name: item.name, image: item.image, valueText: formatNumber(item.value), source: item.source,
        anecdote: item.anecdote ?? '', fetching: false, from: item.name,
      })
    } catch (e) {
      patch(id, { fetching: false, error: e instanceof Error ? e.message : 'Élément introuvable dans la base.' })
    }
  }
  /** « Changer » : un autre élément de la base, toujours bien écarté des autres valeurs. */
  async function replaceItem(index: number) {
    if (!canReplace) return
    const target = items[index]
    patch(target.id, { fetching: true, error: null })
    try {
      const current = items.map((x) => ({ name: x.name.trim(), value: parseNumber(x.valueText) ?? 0 }))
      const item = await requestReplace({ kind: 'classement', set: rankingSet, unit: scope.unit, current, index })
      if ('value' in item && 'source' in item && 'name' in item) {
        patch(target.id, { name: item.name, image: item.image, valueText: formatNumber(item.value), source: item.source, anecdote: item.anecdote ?? '', fetching: false, from: item.name })
      } else {
        patch(target.id, { fetching: false, error: 'Aucun autre élément disponible.' })
      }
    } catch (e) {
      patch(target.id, { fetching: false, error: e instanceof Error ? e.message : 'Aucun autre élément disponible.' })
    }
  }
  function move(i: number, d: -1 | 1) {
    setItems((xs) => {
      const j = i + d
      if (j < 0 || j >= xs.length) return xs
      const next = [...xs]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }
  async function upload(id: string, blob: Blob) {
    patch(id, { busy: true, error: null })
    try {
      const path = await uploadImage(blob, 'classement.png')
      patch(id, { image: path, busy: false, from: undefined })
    } catch (e) {
      patch(id, { busy: false, error: userMessage(e, 'Envoi impossible.') })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    const errs: string[] = []
    if (!prompt.trim()) errs.push('Consigne : à renseigner.')
    if (!Number.isInteger(content.seconds) || content.seconds < 10 || content.seconds > 180) errs.push('Durée : entier entre 10 et 180 secondes.')
    if (items.length < MIN_ITEMS || items.length > MAX_ITEMS) errs.push('Éléments : de 4 à 10 attendus.')
    items.forEach((it, i) => {
      const where = `Élément ${i + 1}`
      if (!it.name.trim()) errs.push(`${where} : nom à renseigner.`)
      if (!it.image) errs.push(`${where} : image à ajouter.`)
      if (parseNumber(it.valueText) === null) errs.push(`${where} : valeur numérique attendue (ex. 1 234,5).`)
      if (!/^https?:\/\/\S+$/.test(it.source.trim())) errs.push(`${where} : lien source (http ou https) à renseigner.`)
    })
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) errs.push('Points : entier positif ou nul attendu.')
    if (errs.length > 0) return setErrors(errs)
    const v = validateQuestionContent('classement', content)
    if (!v.ok) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      const saved = await saveQuestion({ id: questionId, themeId, format: 'classement', content, points })
      router.push(afterSavePath({ returnTo, themeId, savedId: saved.id, created: !questionId }))
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setSaving(false)
    }
  }

  const h2 = 'text-xl font-bold'
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. La consigne</h2>
        <label className="flex flex-col gap-1">Consigne
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className={field} placeholder="Du plus ancien au plus récent" />
        </label>
        <label className="flex flex-col gap-1">Sens
          <select value={direction} onChange={(e) => setDirection(e.target.value as 'asc' | 'desc')} className={field}>
            <option value="asc">Valeurs croissantes (du plus petit au plus grand)</option>
            <option value="desc">Valeurs décroissantes</option>
          </select>
        </label>
        <InvertDirection onInvert={invert} hint="La consigne, le bon ordre et l’ordre des éléments saisis s’inversent." />
        <label className="flex flex-col gap-1">Unité
          <input value={unit} onChange={(e) => setUnit(e.target.value)} className={`${field} w-48`} placeholder="ex. m, km²" />
        </label>
        <label className="flex flex-col gap-1">Durée (secondes)
          <input type="number" min={10} max={180} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Les éléments</h2>
        {items.map((it, i) => (
          <fieldset key={it.id} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
            <legend className="px-2 font-bold">Élément {i + 1}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)}>Monter</button>
              <button type="button" className={small} disabled={i === items.length - 1} onClick={() => move(i, 1)}>Descendre</button>
              <button type="button" className={small} disabled={items.length <= MIN_ITEMS}
                onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}>Retirer</button>
              {canReplace ? (
                <button type="button" className={small} disabled={anyBusy} onClick={() => void replaceItem(i)}>
                  {it.fetching ? 'Recherche…' : '↻ Changer'}
                </button>
              ) : null}
            </div>
            <label className="flex flex-col gap-1">Nom
              <NameSearch questionId={questionId} value={it.name} onChange={(name) => patch(it.id, { name })} onPick={(r) => void pickItem(it.id, r)}
                kind="mesure" scope={scope} className={field} busy={it.fetching} disabled={it.fetching}
                placeholder={unit.trim() ? `Tape pour chercher (valeurs en ${unit.trim()})…` : 'Nom (indique l’unité pour chercher dans la base)'} />
            </label>
            {it.from && it.name.trim() && normalizeAnswer(it.name) !== normalizeAnswer(it.from) ? (
              <p className="-mt-2 text-sm text-amber-200">Valeur, lien et photo viennent encore de « {it.from} » : choisis dans la liste ou mets-les à jour.</p>
            ) : null}
            {it.hint ? <p className="-mt-2 text-sm text-amber-200">{it.hint}</p> : null}
            <label className="flex flex-col gap-1">Valeur{unit.trim() ? ` (${unit.trim()})` : ''}
              <input inputMode="decimal" value={it.valueText} onChange={(e) => patch(it.id, { valueText: e.target.value, from: undefined, hint: undefined })} className={field} placeholder="ex. 1 234,5" />
            </label>
            {it.valueText.trim() !== '' && parseNumber(it.valueText) === null
              ? <p role="alert" className="-mt-2 text-sm text-red-300">Valeur illisible : écris un nombre (virgule acceptée).</p> : null}
            <label className="flex flex-col gap-1">Source (lien)
              <input type="url" value={it.source} onChange={(e) => patch(it.id, { source: e.target.value })} className={field} placeholder="https://…" />
            </label>
            <label className="flex flex-col gap-1">Anecdote (facultative)
              <input value={it.anecdote} onChange={(e) => patch(it.id, { anecdote: e.target.value })} className={field} />
            </label>
            {it.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mediaUrl(it.image)} alt={it.name || `Élément ${i + 1}`} className="h-32 w-32 rounded-2xl object-cover object-[50%_15%]" />
            ) : null}
            <ItemPhoto
              name={it.name.trim()}
              label={it.image ? "Changer l'image" : 'Image'}
              uploading={it.busy}
              onPick={(blob) => void upload(it.id, blob)}
              onBusy={(b) => patch(it.id, { fetching: b })}
            />
            {it.busy ? <p role="status" className="text-sm">Envoi de l&apos;image…</p> : null}
            {it.error ? <p role="alert" className="text-sm text-red-300">{it.error}</p> : null}
          </fieldset>
        ))}
        <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={items.length >= MAX_ITEMS}
          onClick={() => setItems((xs) => [...xs, emptyItem(xs.map((x) => x.id))])}>Ajouter un élément</button>
        {items.length >= MAX_ITEMS ? <p className="text-sm text-cream/70">10 éléments au maximum.</p> : null}
        <p className="text-sm text-cream/70">L&apos;ordre de saisie n&apos;a pas d&apos;importance : le bon ordre est calculé à partir des valeurs.</p>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="classement" content={content} points={pointsText} />
        <Preview content={content} />
        {errors.length > 0 ? (
          <ul role="alert" className="list-disc rounded-2xl bg-red-500/20 p-4 pl-8 text-red-200">
            {errors.map((m) => <li key={m}>{m}</li>)}
          </ul>
        ) : null}
        <button type="submit" disabled={saving || anyBusy} className={btn}>Enregistrer la question</button>
      </section>
    </form>
  )
}
