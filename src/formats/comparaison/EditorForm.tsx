'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { requestReplace } from '@/client/generate'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { ItemPhoto } from '../shared/ItemPhoto'
import { NameSearch } from '../shared/NameSearch'
import type { SearchResult } from '@/server/generate'
import { normalizeAnswer } from '@/lib/matching'
import { validateQuestionContent } from '../registry'
import type { EditorProps } from '../types'
import type { ComparaisonContent, ComparaisonItem } from './definition'
import { formatNumber, parseNumber } from './parse-number'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'
import { InvertDirection } from '../shared/InvertDirection'
import { invertPrompt } from '@/lib/invert-prompt'

/**
 * `busy` : envoi de l'image ; `fetching` : récupération en cours (recherche Wikimedia, lien ou base).
 * `from` : nom de l'élément dont viennent valeur, lien et photo ; si le nom tapé s'en écarte, on prévient.
 */
interface ItemState { name: string; image: string; valueText: string; source: string; busy: boolean; fetching: boolean; error: string | null; from?: string; hint?: string }
interface PairState { id: number; a: ItemState; b: ItemState; note?: string }
type Side = 'a' | 'b'

const MAX_PAIRS = 10
/** Identifiant local stable d'une paire (clé React et cible des envois d'image). */
let lastId = 0
const newId = () => ++lastId
const emptyItem = (): ItemState => ({ name: '', image: '', valueText: '', source: '', busy: false, fetching: false, error: null })
const fromItem = (it: ComparaisonItem): ItemState => ({
  name: it.name, image: it.image, valueText: formatNumber(it.value), source: it.source, busy: false, fetching: false, error: null, from: it.name,
})
const toItem = (s: ItemState): ComparaisonItem => ({
  name: s.name.trim(), image: s.image, value: parseNumber(s.valueText) ?? 0, source: s.source.trim(),
})

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo, origin }: EditorProps<ComparaisonContent>) {
  const [replacing, setReplacing] = useState<number | null>(null)
  const [replaceError, setReplaceError] = useState<string | null>(null)
  const router = useRouter()
  const [prompt, setPrompt] = useState(initial?.prompt ?? '')
  const [direction, setDirection] = useState<'max' | 'min'>(initial?.direction ?? 'max')
  const [unit, setUnit] = useState(initial?.unit ?? '')
  const [secondsText, setSecondsText] = useState(String(initial?.seconds ?? 20))
  const [pairs, setPairs] = useState<PairState[]>(() =>
    initial?.pairs.length
      ? initial.pairs.map((p) => ({ id: newId(), a: fromItem(p.a), b: fromItem(p.b), note: p.note ?? '' }))
      : [{ id: newId(), a: emptyItem(), b: emptyItem() }])
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const anyBusy = pairs.some((p) => p.a.busy || p.b.busy || p.a.fetching || p.b.fetching)
  const content: ComparaisonContent = {
    prompt: prompt.trim(), direction, unit: unit.trim(), seconds: Number(secondsText.trim()),
    pairs: pairs.map((p) => ({ a: toItem(p.a), b: toItem(p.b), ...(p.note?.trim() ? { note: p.note.trim() } : {}) })),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  // Jeu d'origine connu juste après « Générer » ; sinon (question rouverte, réserve) on cherche par unité.
  const pairSet = origin?.kind === 'comparaison' ? origin.set : undefined
  const scope = { pairSet, unit: unit.trim() || undefined }
  const canReplace = pairSet !== undefined || unit.trim() !== ''

  /** « Changer » : une autre paire de valeurs proches, aucun élément déjà présent. */
  async function replacePair(id: number) {
    if (!canReplace) return
    setReplacing(id)
    setReplaceError(null)
    try {
      const current = pairs.flatMap((p) => [p.a.name.trim(), p.b.name.trim()]).filter(Boolean)
      const item = await requestReplace({ kind: 'comparaison', set: pairSet, unit: scope.unit, current })
      if ('a' in item && 'b' in item) setPairs((ps) => ps.map((p) => (p.id === id ? { id, a: fromItem(item.a), b: fromItem(item.b) } : p)))
    } catch (e) {
      setReplaceError(e instanceof Error ? e.message : 'Aucune autre paire disponible.')
    } finally {
      setReplacing(null)
    }
  }
  /** Élément choisi dans les suggestions du nom : valeur, lien et photo viennent de la base. */
  async function pickItem(id: number, side: Side, r: SearchResult) {
    patch(id, side, { name: r.name, fetching: true, error: null, hint: undefined })
    try {
      const item = await requestReplace({ kind: 'mesure', pick: r.name, ...scope, ...(r.outside ? { outside: true } : {}) })
      if (!('value' in item) || !('source' in item)) throw new Error('Élément introuvable dans la base.')
      if (r.outside) {
        // Autre unité (un personnage n'a qu'une taille) : photo et lien seulement, la valeur est à taper.
        patch(id, side, { name: item.name, image: item.image, valueText: '', source: item.source, fetching: false, from: undefined,
          hint: `La base n'a pas de valeur en ${unit.trim() || 'cette unité'} pour cet élément (seulement ${r.detail}) : tape-la.` })
      } else {
        patch(id, side, { name: item.name, image: item.image, valueText: formatNumber(item.value), source: item.source, fetching: false, from: item.name })
      }
    } catch (e) {
      patch(id, side, { fetching: false, error: e instanceof Error ? e.message : 'Élément introuvable dans la base.' })
    }
  }
  /** Sens inversé : consigne réécrite (le plus grand ↔ le plus petit) ; les bonnes réponses suivent le sens. */
  function invert(): boolean {
    setDirection((d) => (d === 'max' ? 'min' : 'max'))
    const next = invertPrompt(prompt)
    if (next) setPrompt(next)
    return next !== null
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
      patch(id, side, { image: path, busy: false, from: undefined })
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
      const saved = await saveQuestion({ id: questionId, themeId, format: 'comparaison', content, points })
      router.push(afterSavePath({ returnTo, themeId, savedId: saved.id, created: !questionId }))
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
        <h4 className="font-bold text-gold">Élément {side.toUpperCase()}</h4>
        <label className="flex flex-col gap-1">Nom
          <NameSearch questionId={questionId} value={it.name} onChange={(name) => set({ name })} onPick={(r) => void pickItem(p.id, side, r)}
            kind="mesure" scope={scope} className={field} busy={it.fetching} disabled={it.fetching}
            placeholder={unit.trim() ? `Tape pour chercher (valeurs en ${unit.trim()})…` : 'Nom (indique l’unité pour chercher dans la base)'} />
        </label>
        {it.from && it.name.trim() && normalizeAnswer(it.name) !== normalizeAnswer(it.from) ? (
          <p className="-mt-2 text-sm text-amber-200">Valeur, lien et photo viennent encore de « {it.from} » : choisis dans la liste ou mets-les à jour.</p>
        ) : null}
        {it.hint ? <p className="-mt-2 text-sm text-amber-200">{it.hint}</p> : null}
        <label className="flex flex-col gap-1">Valeur{unit.trim() ? ` (${unit.trim()})` : ''}
          <input inputMode="decimal" value={it.valueText} onChange={(e) => set({ valueText: e.target.value, from: undefined, hint: undefined })} className={field} placeholder="ex. 1 234,5" />
        </label>
        {it.valueText.trim() !== '' && parseNumber(it.valueText) === null
          ? <p role="alert" className="-mt-2 text-sm text-red-300">Valeur illisible : écris un nombre (virgule acceptée).</p> : null}
        <label className="flex flex-col gap-1">Lien source
          <input type="url" value={it.source} onChange={(e) => set({ source: e.target.value })} className={field} placeholder="https://…" />
        </label>
        {it.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(it.image)} alt={it.name || `Élément ${side.toUpperCase()}`} className="h-32 w-32 rounded-2xl object-cover object-[50%_15%]" />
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
        <InvertDirection onInvert={invert} hint="La consigne et la bonne réponse de chaque paire s’inversent." />
        <label className="flex flex-col gap-1">Unité
          <input value={unit} onChange={(e) => setUnit(e.target.value)} className={`${field} w-48`} placeholder="ex. m, km²" />
        </label>
        <label className="flex flex-col gap-1">Durée du vote (secondes)
          <input type="number" min={5} max={120} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Les paires</h2>
        <p className="rounded-xl bg-white/5 px-3 py-2 text-sm text-cream/80">
          On compare : <b>{prompt.trim() || 'consigne à écrire'}</b>{unit.trim() ? <> — valeurs en <b>{unit.trim()}</b></> : null}
          {' '}· {direction === 'max' ? 'le plus grand gagne' : 'le plus petit gagne'}
        </p>
        {replaceError ? <p role="alert" className="text-sm text-red-300">{replaceError}</p> : null}
        {pairs.map((p, i) => (
          <fieldset key={p.id} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
            <legend className="px-2 font-bold">Paire {i + 1}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)}>Monter</button>
              <button type="button" className={small} disabled={i === pairs.length - 1} onClick={() => move(i, 1)}>Descendre</button>
              <button type="button" className={small} disabled={pairs.length <= 1}
                onClick={() => setPairs((ps) => ps.filter((x) => x.id !== p.id))}>Retirer</button>
              {canReplace ? (
                <button type="button" className={small} disabled={replacing !== null} onClick={() => void replacePair(p.id)}>
                  {replacing === p.id ? 'Recherche…' : '↻ Changer'}
                </button>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 md:flex-row">
              {itemFields(p, 'a')}
              {itemFields(p, 'b')}
            </div>
            <label className="flex flex-col gap-1 text-sm">Commentaire pour l&apos;animateur (facultatif, vu seulement sur la télécommande pendant cette paire)
              <textarea value={p.note ?? ''} onChange={(e) => setPairs((ps) => ps.map((x) => (x.id === p.id ? { ...x, note: e.target.value } : x)))}
                className={field} rows={2} placeholder="Ex. : vitesse limitée à 40 km/h, vérification effectuée" />
            </label>
          </fieldset>
        ))}
        <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={pairs.length >= MAX_PAIRS}
          onClick={() => setPairs((ps) => [...ps, { id: newId(), a: emptyItem(), b: emptyItem() }])}>Ajouter une paire</button>
        {pairs.length >= MAX_PAIRS ? <p className="text-sm text-cream/70">10 paires au maximum.</p> : null}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="comparaison" content={content} points={pointsText} />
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
