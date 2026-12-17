'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { uploadImage, userMessage } from '@/client/image-tools'
import { requestReplace } from '@/client/generate'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { formatNumber, parseNumber } from '../comparaison/parse-number'
import { validateQuestionContent } from '../registry'
import { ItemPhoto } from '../shared/ItemPhoto'
import type { EditorProps } from '../types'
import { totalPrice, type JustePrixContent, type JustePrixItem } from './definition'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'
import { NameSearch } from '../shared/NameSearch'
import { euro } from './view-logic'

/** `busy` : envoi de l'image ; `fetching` : récupération en cours (recherche Wikimedia ou lien). */
interface ItemState {
  id: string; name: string; description: string; image: string; priceText: string
  busy: boolean; fetching: boolean; error: string | null
}

const MIN_ITEMS = 1
const MAX_ITEMS = 6
const START_ITEMS = 3
const MAX_PRICE = 10_000_000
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
  id: newId(taken), name: '', description: '', image: '', priceText: '', busy: false, fetching: false, error: null,
})
const fromItem = (it: JustePrixItem): ItemState => ({
  id: it.id, name: it.name, description: it.description ?? '', image: it.image, priceText: formatNumber(it.price),
  busy: false, fetching: false, error: null,
})
/** Prix entier uniquement (espaces et insécables acceptés) ; `null` si illisible ou décimal. */
function parsePrice(text: string): number | null {
  const n = parseNumber(text)
  return n !== null && Number.isInteger(n) ? n : null
}
const toItem = (s: ItemState): JustePrixItem => ({
  id: s.id, name: s.name.trim(), image: s.image, price: parsePrice(s.priceText) ?? 0,
  ...(s.description.trim() ? { description: s.description.trim() } : {}),
})
function initialItems(initial?: JustePrixContent): ItemState[] {
  if (initial?.items.length) return initial.items.map(fromItem)
  const out: ItemState[] = []
  while (out.length < START_ITEMS) out.push(emptyItem(out.map((i) => i.id)))
  return out
}

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo }: EditorProps<JustePrixContent>) {
  const router = useRouter()
  const [secondsText, setSecondsText] = useState(String(initial?.seconds ?? 60))
  const [items, setItems] = useState<ItemState[]>(() => initialItems(initial))
  const [source, setSource] = useState(initial?.source ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  /** Dernier objet supprimé, pour « Annuler » (sa place dans la liste au moment de la suppression). */
  const [removed, setRemoved] = useState<{ item: ItemState; index: number } | null>(null)

  // Aussi verrou des « ↻ Changer » : un seul remplacement à la fois (deux tirages simultanés s'ignoreraient).
  const anyBusy = items.some((it) => it.busy || it.fetching)
  const content: JustePrixContent = {
    items: items.map(toItem), seconds: Number(secondsText.trim()),
    ...(source.trim() ? { source: source.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  /** Modifie un objet par son identifiant stable (jamais par index : sûr pendant un envoi). */
  function patch(id: string, change: Partial<ItemState>) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...change } : x)))
  }
  /** Supprime un objet d'un clic ; « Annuler » le remet à sa place tant qu'on n'en a pas supprimé un autre. */
  function removeItem(id: string) {
    const index = items.findIndex((x) => x.id === id)
    if (index < 0 || items.length <= MIN_ITEMS) return
    setRemoved({ item: { ...items[index], busy: false, fetching: false }, index })
    setItems((xs) => xs.filter((x) => x.id !== id))
  }
  function undoRemove() {
    if (!removed) return
    setItems((xs) => (xs.length >= MAX_ITEMS || xs.some((x) => x.id === removed.item.id) ? xs
      : [...xs.slice(0, removed.index), removed.item, ...xs.slice(removed.index)]))
    setRemoved(null)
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
  /**
   * « Changer » : un autre objet de la base, d'un thème absent du ticket si possible ;
   * avec `pick`, l'objet choisi dans la recherche. Son image est copiée dans le stockage.
   */
  async function replaceItem(id: string, pick?: string) {
    patch(id, { fetching: true, error: null })
    try {
      const current = items.filter((x) => x.id !== id || pick === undefined).map((x) => x.name.trim()).filter(Boolean)
      const item = await requestReplace({ kind: 'juste-prix', current, ...(pick !== undefined ? { pick } : {}) })
      if ('price' in item) patch(id, { name: item.name, image: item.image, priceText: formatNumber(item.price), description: '', fetching: false })
      else patch(id, { fetching: false, error: 'Aucun autre objet disponible.' })
    } catch (e) {
      patch(id, { fetching: false, error: userMessage(e, 'Aucun autre objet disponible.') })
    }
  }
  async function upload(id: string, blob: Blob) {
    patch(id, { busy: true, error: null })
    try {
      const path = await uploadImage(blob, 'juste-prix.png')
      patch(id, { image: path, busy: false })
    } catch (e) {
      patch(id, { busy: false, error: userMessage(e, 'Envoi impossible.') })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (anyBusy) return
    const points = Number(pointsText.trim())
    const errs: string[] = []
    if (!Number.isInteger(content.seconds) || content.seconds < 10 || content.seconds > 180) errs.push('Durée : entier entre 10 et 180 secondes.')
    if (items.length < MIN_ITEMS || items.length > MAX_ITEMS) errs.push('Objets : de 1 à 6 attendus.')
    items.forEach((it, i) => {
      const where = `Objet ${i + 1}`
      if (!it.name.trim()) errs.push(`${where} : nom à renseigner.`)
      if (!it.image) errs.push(`${where} : image à ajouter.`)
      const price = parsePrice(it.priceText)
      if (it.priceText.trim() === '') errs.push(`${where} : prix à renseigner.`)
      else if (parseNumber(it.priceText) !== null && price === null) errs.push(`${where} : Le prix doit être un nombre entier d'euros.`)
      else if (price === null || price < 0 || price > MAX_PRICE) errs.push(`${where} : prix entier entre 0 et 10 000 000 €.`)
    })
    if (source.trim() && !/^https?:\/\/\S+$/.test(source.trim())) errs.push('Source : lien http ou https attendu.')
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) errs.push('Points : entier positif ou nul attendu.')
    if (errs.length > 0) return setErrors(errs)
    const v = validateQuestionContent('juste-prix', content)
    if (!v.ok) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      const saved = await saveQuestion({ id: questionId, themeId, format: 'juste-prix', content, points })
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
        <h2 className={h2}>1. Les objets</h2>
        {items.map((it, i) => {
          const price = parsePrice(it.priceText)
          return (
            <fieldset key={it.id} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
              <legend className="px-2 font-bold">Objet {i + 1}</legend>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)}>Monter</button>
                <button type="button" className={small} disabled={i === items.length - 1} onClick={() => move(i, 1)}>Descendre</button>
                <button type="button" className={small} disabled={anyBusy} onClick={() => void replaceItem(it.id)}>
                  {it.fetching ? 'Recherche…' : '↻ Changer (au hasard)'}
                </button>
                <button type="button" disabled={items.length <= MIN_ITEMS} onClick={() => removeItem(it.id)}
                  aria-label={`Supprimer l'objet ${i + 1}${it.name.trim() ? ` (${it.name.trim()})` : ''}`}
                  title={items.length <= MIN_ITEMS ? 'Il faut au moins un objet' : 'Supprimer cet objet du ticket'}
                  className="ml-auto rounded-xl bg-red-500/25 px-3 py-2 text-sm font-bold text-red-100 hover:bg-red-500/40 disabled:opacity-30">
                  ✕ Supprimer
                </button>
              </div>
              <label className="flex flex-col gap-1">Nom
                <NameSearch questionId={questionId} value={it.name} onChange={(name) => patch(it.id, { name })} onPick={(r) => void replaceItem(it.id, r.name)}
                  kind="prix" className={field} busy={it.fetching} disabled={it.fetching}
                  placeholder="Tape un objet : yacht, kebab, Rolex… (prix et photo viennent de la base)" />
              </label>
              <label className="flex flex-col gap-1">Description (facultative)
                <input value={it.description} onChange={(e) => patch(it.id, { description: e.target.value })} className={field} />
              </label>
              <label className="flex flex-col gap-1">Prix (€)
                <input inputMode="numeric" value={it.priceText} onChange={(e) => patch(it.id, { priceText: e.target.value })} className={`${field} w-48`} placeholder="ex. 1 234" />
              </label>
              {it.priceText.trim() !== '' && price === null
                ? <p role="alert" className="-mt-2 text-sm text-red-300">
                    {parseNumber(it.priceText) !== null ? "Le prix doit être un nombre entier d'euros." : 'Prix illisible : écris un nombre entier.'}
                  </p> : null}
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(it.image)} alt={it.name || `Objet ${i + 1}`} className="h-32 w-32 rounded-2xl object-cover" />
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
          )
        })}
        {removed ? (
          <p role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 px-4 py-2 text-sm">
            Objet « {removed.item.name.trim() || 'sans nom'} » supprimé.
            <button type="button" className={small} disabled={items.length >= MAX_ITEMS} onClick={undoRemove}>Annuler</button>
          </p>
        ) : null}
        <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={items.length >= MAX_ITEMS}
          onClick={() => setItems((xs) => [...xs, emptyItem(xs.map((x) => x.id))])}>Ajouter un objet</button>
        {items.length >= MAX_ITEMS ? <p className="text-sm text-cream/70">6 objets au maximum.</p> : null}
        <p className="text-lg font-bold">Prix total : {euro(totalPrice(content))}</p>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Le jeu</h2>
        <label className="flex flex-col gap-1">Durée par tour (secondes)
          <input type="number" min={10} max={180} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <label className="flex flex-col gap-1">Source (lien, facultatif)
          <input type="url" value={source} onChange={(e) => setSource(e.target.value)} className={field} placeholder="https://…" />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="juste-prix" content={content} points={pointsText} />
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
