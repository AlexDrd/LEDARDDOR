'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { ImageSourcePicker } from '../swap-face/ImageSourcePicker'
import { PhotoSearch } from '../swap-face/PhotoSearch'
import { validateQuestionContent } from '../registry'
import type { EditorProps } from '../types'
import type { ComparaisonContent, ComparaisonItem } from './definition'
import { formatNumber, parseNumber } from './parse-number'
import { Preview } from './Preview'

/** `busy` : envoi de l'image ; `fetching` : récupération en cours (recherche Wikimedia ou lien). */
interface ItemState { name: string; image: string; valueText: string; source: string; busy: boolean; fetching: boolean; error: string | null }
interface PairState { id: number; a: ItemState; b: ItemState }
type Side = 'a' | 'b'

const MAX_PAIRS = 10
/** Identifiant local stable d'une paire (clé React et cible des envois d'image). */
let lastId = 0
const newId = () => ++lastId
const emptyItem = (): ItemState => ({ name: '', image: '', valueText: '', source: '', busy: false, fetching: false, error: null })
const fromItem = (it: ComparaisonItem): ItemState => ({
  name: it.name, image: it.image, valueText: formatNumber(it.value), source: it.source, busy: false, fetching: false, error: null,
})
const toItem = (s: ItemState): ComparaisonItem => ({
  name: s.name.trim(), image: s.image, value: parseNumber(s.valueText) ?? 0, source: s.source.trim(),
})

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

/** Image d'un élément : recherche Wikimedia (repliée par défaut) puis collage, fichier ou lien. */
function ItemPhoto({ name, label, uploading, onPick, onBusy }: {
  name: string
  label: string
  uploading: boolean
  onPick: (blob: Blob) => void
  onBusy: (b: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [searchBusy, setSearchBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const busy = searchBusy || linkBusy
  // Rappel parent lu via une référence : son identité change à chaque rendu du formulaire.
  const onBusyRef = useRef(onBusy)
  useEffect(() => {
    onBusyRef.current = onBusy
  })
  useEffect(() => {
    onBusyRef.current(busy)
  }, [busy])

  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={`${small} w-fit`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Fermer la recherche' : 'Chercher une photo'}
      </button>
      {/* Toujours monté, masqué quand replié : la requête et les résultats survivent à la fermeture. */}
      <div className={open ? 'flex flex-col gap-3' : 'hidden'}>
        <PhotoSearch
          initialQuery={name}
          onPick={(blob) => { setOpen(false); onPick(blob) }}
          disabled={linkBusy || uploading}
          onBusy={setSearchBusy}
        />
      </div>
      <ImageSourcePicker label={label} busy={uploading || searchBusy} onBusy={setLinkBusy} onPick={onPick} />
    </div>
  )
}

export function EditorForm({ themeId, questionId, initial, initialPoints = 1 }: EditorProps<ComparaisonContent>) {
  const router = useRouter()
  const [prompt, setPrompt] = useState(initial?.prompt ?? '')
  const [direction, setDirection] = useState<'max' | 'min'>(initial?.direction ?? 'max')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [secondsText, setSecondsText] = useState(String(initial?.seconds ?? 20))
  const [pairs, setPairs] = useState<PairState[]>(() =>
    initial?.pairs.length
      ? initial.pairs.map((p) => ({ id: newId(), a: fromItem(p.a), b: fromItem(p.b) }))
      : [{ id: newId(), a: emptyItem(), b: emptyItem() }])
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const anyBusy = pairs.some((p) => p.a.busy || p.b.busy || p.a.fetching || p.b.fetching)
  const content: ComparaisonContent = {
    prompt: prompt.trim(), direction, unit: unit.trim(), seconds: Number(secondsText.trim()),
    pairs: pairs.map((p) => ({ a: toItem(p.a), b: toItem(p.b) })),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  /** Modifie un élément par l'identifiant stable de sa paire (jamais par index : sûr pendant un envoi). */
  function patch(id: number, side: Side, change: Partial<ItemState>) {
    setPairs((ps) => ps.map((p) => (p.id === id ? { ...p, [side]: { ...p[side], ...change } } : p)))
  }
  function move(i: number, d: -1 | 1) {
    setPairs((ps) => {
      const j = i + d
      if (j < 0 || j >= ps.length) return ps
      const next = [...ps]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }
  async function upload(id: number, side: Side, blob: Blob) {
    patch(id, side, { busy: true, error: null })
    try {
      const path = await uploadImage(blob, 'comparaison.png')
      patch(id, side, { image: path, busy: false })
    } catch (e) {
      patch(id, side, { busy: false, error: userMessage(e, 'Envoi impossible.') })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) return setErrors(['Points : entier positif ou nul attendu.'])
    const errs: string[] = []
    if (!prompt.trim()) errs.push('Consigne : à renseigner.')
    if (!Number.isInteger(content.seconds) || content.seconds < 5 || content.seconds > 120) errs.push('Durée du vote : entier entre 5 et 120 secondes.')
    pairs.forEach((p, i) => {
      for (const side of ['a', 'b'] as const) {
        const it = p[side]
        const where = `Paire ${i + 1}, ${side.toUpperCase()}`
        if (!it.name.trim()) errs.push(`${where} : nom à renseigner.`)
        if (!it.image) errs.push(`${where} : image à ajouter.`)
        if (parseNumber(it.valueText) === null) errs.push(`${where} : valeur numérique attendue (ex. 1 234,5).`)
        if (!/^https?:\/\/\S+$/.test(it.source.trim())) errs.push(`${where} : lien source (http ou https) à renseigner.`)
      }
    })
    if (errs.length > 0) return setErrors(errs)
    const v = validateQuestionContent('comparaison', content)
    if (!v.ok) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      await saveQuestion({ id: questionId, themeId, format: 'comparaison', content, points })
      router.push(`/atelier/themes/${themeId}`)
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setSaving(false)
    }
  }

  const h2 = 'text-xl font-bold'
  function itemFields(p: PairState, side: Side) {
    const it = p[side]
    const set = (change: Partial<ItemState>) => patch(p.id, side, change)
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-2xl bg-white/5 p-3">
        <h4 className="font-bold text-[#B8864B]">Élément {side.toUpperCase()}</h4>
        <label className="flex flex-col gap-1">Nom
          <input value={it.name} onChange={(e) => set({ name: e.target.value })} className={field} />
        </label>
        <label className="flex flex-col gap-1">Valeur
          <input inputMode="decimal" value={it.valueText} onChange={(e) => set({ valueText: e.target.value })} className={field} placeholder="ex. 1 234,5" />
        </label>
        {it.valueText.trim() !== '' && parseNumber(it.valueText) === null
          ? <p role="alert" className="-mt-2 text-sm text-red-300">Valeur illisible : écris un nombre (virgule acceptée).</p> : null}
        <label className="flex flex-col gap-1">Lien source
          <input type="url" value={it.source} onChange={(e) => set({ source: e.target.value })} className={field} placeholder="https://…" />
        </label>
        {it.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(it.image)} alt={it.name || `Élément ${side.toUpperCase()}`} className="h-32 w-32 rounded-2xl object-cover" />
        ) : null}
        <ItemPhoto
          name={it.name.trim()}
          label={it.image ? "Changer l'image" : 'Image'}
          uploading={it.busy}
          onPick={(blob) => void upload(p.id, side, blob)}
          onBusy={(b) => set({ fetching: b })}
        />
        {it.busy ? <p role="status" className="text-sm">Envoi de l&apos;image…</p> : null}
        {it.error ? <p role="alert" className="text-sm text-red-300">{it.error}</p> : null}
      </div>
    )
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. La consigne</h2>
        <label className="flex flex-col gap-1">Consigne
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} className={field} placeholder="Lequel est le plus grand ?" />
        </label>
        <label className="flex flex-col gap-1">Sens
          <select value={direction} onChange={(e) => setDirection(e.target.value as 'max' | 'min')} className={field}>
            <option value="max">Le plus grand gagne</option>
            <option value="min">Le plus petit gagne</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">Unité
          <input value={unit} onChange={(e) => setUnit(e.target.value)} className={`${field} w-48`} placeholder="ex. m, km²" />
        </label>
        <label className="flex flex-col gap-1">Durée du vote (secondes)
          <input type="number" min={5} max={120} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Les paires</h2>
        {pairs.map((p, i) => (
          <fieldset key={p.id} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
            <legend className="px-2 font-bold">Paire {i + 1}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)}>Monter</button>
              <button type="button" className={small} disabled={i === pairs.length - 1} onClick={() => move(i, 1)}>Descendre</button>
              <button type="button" className={small} disabled={pairs.length <= 1}
                onClick={() => setPairs((ps) => ps.filter((x) => x.id !== p.id))}>Retirer</button>
            </div>
            <div className="flex flex-col gap-3 md:flex-row">
              {itemFields(p, 'a')}
              {itemFields(p, 'b')}
            </div>
          </fieldset>
        ))}
        <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={pairs.length >= MAX_PAIRS}
          onClick={() => setPairs((ps) => [...ps, { id: newId(), a: emptyItem(), b: emptyItem() }])}>Ajouter une paire</button>
        {pairs.length >= MAX_PAIRS ? <p className="text-sm text-white/70">10 paires au maximum.</p> : null}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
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
