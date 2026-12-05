'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { validateQuestionContent } from '../registry'
import { ItemPhoto } from '../shared/ItemPhoto'
import type { EditorProps } from '../types'
import type { DuelContent } from './definition'
import { Preview } from './Preview'

type Variant = DuelContent['variant']
const VARIANTS: { id: Variant; label: string }[] = [
  { id: 'orthographe', label: 'Orthographe' },
  { id: 'calcul', label: 'Calcul mental' },
  { id: 'visages', label: 'Grille de visages' },
]

const MIN_FACES = 4
const MAX_FACES = 30
const MAX_CALCS = 60

/** `busy` : envoi de l'image ; `fetching` : récupération en cours (recherche Wikimedia ou lien). */
interface FaceState { rowId: string; name: string; image: string; busy: boolean; fetching: boolean; error: string | null }
interface CalcState { rowId: string; q: string; a: string }

// Identifiants de ligne côté client seulement (clés React et état d'image) : jamais enregistrés.
const rowId = () => crypto.randomUUID()
const emptyFace = (): FaceState => ({ rowId: rowId(), name: '', image: '', busy: false, fetching: false, error: null })
const emptyCalc = (): CalcState => ({ rowId: rowId(), q: '', a: '' })
const times = <T,>(n: number, make: () => T): T[] => Array.from({ length: n }, make)

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

export function EditorForm({ themeId, questionId, initial, initialPoints = 1 }: EditorProps<DuelContent>) {
  const router = useRouter()
  const [variant, setVariant] = useState<Variant>(initial?.variant ?? 'orthographe')
  const [livesText, setLivesText] = useState(String(initial?.lives ?? 3))
  // Un brouillon par variante : changer de variante ne perd rien, seule la variante active est enregistrée.
  const [wordsText, setWordsText] = useState(initial?.variant === 'orthographe' ? initial.words.join('\n') : '')
  const [calcs, setCalcs] = useState<CalcState[]>(() =>
    initial?.variant === 'calcul' && initial.calcs.length
      ? initial.calcs.map((c) => ({ rowId: rowId(), q: c.q, a: c.a }))
      : times(5, emptyCalc))
  const [faces, setFaces] = useState<FaceState[]>(() =>
    initial?.variant === 'visages' && initial.faces.length
      ? initial.faces.map((f) => ({ ...emptyFace(), name: f.name, image: f.image }))
      : times(8, emptyFace))
  const [secondsText, setSecondsText] = useState(String(initial?.variant === 'visages' ? initial.seconds : 30))
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const anyBusy = faces.some((f) => f.busy || f.fetching)
  const words = wordsText.split('\n').map((w) => w.trim()).filter(Boolean)
  const filledCalcs = calcs
    .map((c) => ({ q: c.q.trim(), a: c.a.trim() }))
    .filter((c) => c.q !== '' || c.a !== '')
  const filledFaces = faces.filter((f) => f.name.trim() !== '' || f.image !== '')

  const common = { lives: Number(livesText.trim()), ...(note.trim() ? { note: note.trim() } : {}) }
  const content: DuelContent =
    variant === 'orthographe' ? { variant, ...common, words }
    : variant === 'calcul' ? { variant, ...common, calcs: filledCalcs }
    : { variant, ...common, seconds: Number(secondsText.trim()), faces: filledFaces.map((f) => ({ name: f.name.trim(), image: f.image })) }

  /** Modifie une case par son identifiant stable (jamais par index : sûr pendant un envoi). */
  function patchFace(id: string, change: Partial<FaceState>) {
    setFaces((xs) => xs.map((x) => (x.rowId === id ? { ...x, ...change } : x)))
  }
  function patchCalc(id: string, change: Partial<CalcState>) {
    setCalcs((xs) => xs.map((x) => (x.rowId === id ? { ...x, ...change } : x)))
  }
  async function upload(id: string, blob: Blob) {
    patchFace(id, { busy: true, error: null })
    try {
      const path = await uploadImage(blob, 'duel.png')
      patchFace(id, { image: path, busy: false })
    } catch (e) {
      patchFace(id, { busy: false, error: userMessage(e, 'Envoi impossible.') })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    const errs: string[] = []
    if (livesText.trim() === '' || !Number.isInteger(content.lives) || content.lives < 1 || content.lives > 5) errs.push('Vies : entier entre 1 et 5.')
    if (variant === 'orthographe') {
      if (words.length < 1 || words.length > 60) errs.push('Mots : de 1 à 60 attendus.')
      words.forEach((w, i) => { if (w.length > 60) errs.push(`Mot ${i + 1} : 60 caractères au plus.`) })
    } else if (variant === 'calcul') {
      calcs.forEach((c, i) => {
        const q = c.q.trim(), a = c.a.trim()
        if ((q === '') !== (a === '')) errs.push(`Ligne ${i + 1} : calcul et résultat requis.`)
        else if (q.length > 60 || a.length > 60) errs.push(`Ligne ${i + 1} : 60 caractères au plus.`)
      })
      if (filledCalcs.length < 1 || filledCalcs.length > MAX_CALCS) errs.push('Calculs : de 1 à 60 attendus.')
    } else {
      faces.forEach((f, i) => {
        const hasName = f.name.trim() !== ''
        if (hasName && !f.image) errs.push(`Visage ${i + 1} : image à ajouter.`)
        if (!hasName && f.image) errs.push(`Visage ${i + 1} : nom à renseigner.`)
      })
      if (filledFaces.length < MIN_FACES || filledFaces.length > MAX_FACES) errs.push('Visages : de 4 à 30 attendus.')
      if (secondsText.trim() === '' || !Number.isInteger(content.variant === 'visages' ? content.seconds : 0)
        || (content.variant === 'visages' && (content.seconds < 10 || content.seconds > 120))) errs.push('Mémorisation : entier entre 10 et 120 secondes.')
    }
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) errs.push('Points : entier positif ou nul attendu.')
    if (errs.length > 0) return setErrors(errs)
    const v = validateQuestionContent('duel', content)
    if (!v.ok) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      await saveQuestion({ id: questionId, themeId, format: 'duel', content, points })
      router.push(`/atelier/themes/${themeId}`)
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setSaving(false)
    }
  }

  const h2 = 'text-xl font-bold'
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. Le type de duel</h2>
        <label className="flex flex-col gap-1">Variante
          <select value={variant} onChange={(e) => setVariant(e.target.value as Variant)} className={field}>
            {VARIANTS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
        <p className="text-sm text-cream/70">Changer de variante garde vos saisies en mémoire, mais seule la variante choisie est enregistrée.</p>
        <label className="flex flex-col gap-1">Vies par équipe
          <input type="number" min={1} max={5} value={livesText} onChange={(e) => setLivesText(e.target.value)} className={`${field} w-28`} />
        </label>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Le contenu</h2>
        {variant === 'orthographe' ? (
          <>
            <label className="flex flex-col gap-1">Mots (un par ligne)
              <textarea value={wordsText} onChange={(e) => setWordsText(e.target.value)} className={field} rows={10} />
            </label>
            <p className="text-sm text-cream/70" aria-live="polite">{words.length} {words.length > 1 ? 'mots' : 'mot'}</p>
          </>
        ) : null}

        {variant === 'calcul' ? (
          <>
            {calcs.map((c, i) => (
              <fieldset key={c.rowId} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
                <legend className="px-2 font-bold">Ligne {i + 1}</legend>
                <label className="flex flex-col gap-1">Calcul
                  <input value={c.q} onChange={(e) => patchCalc(c.rowId, { q: e.target.value })} className={field} placeholder="ex. 7 × 8" />
                </label>
                <label className="flex flex-col gap-1">Résultat
                  <input value={c.a} onChange={(e) => patchCalc(c.rowId, { a: e.target.value })} className={field} placeholder="ex. 56 ou 3,5" />
                </label>
                <button type="button" className={`${small} w-fit`} onClick={() => setCalcs((xs) => xs.filter((x) => x.rowId !== c.rowId))}>Retirer</button>
              </fieldset>
            ))}
            <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={calcs.length >= MAX_CALCS}
              onClick={() => setCalcs((xs) => [...xs, emptyCalc()])}>Ajouter un calcul</button>
            <p className="text-sm text-cream/70">Les lignes entièrement vides sont ignorées.</p>
          </>
        ) : null}

        {variant === 'visages' ? (
          <>
            <label className="flex flex-col gap-1">Durée de mémorisation (secondes)
              <input type="number" min={10} max={120} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
            </label>
            {faces.map((f, i) => (
              <fieldset key={f.rowId} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
                <legend className="px-2 font-bold">Visage {i + 1}</legend>
                <label className="flex flex-col gap-1">Nom
                  <input value={f.name} onChange={(e) => patchFace(f.rowId, { name: e.target.value })} className={field} />
                </label>
                {f.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(f.image)} alt={f.name || `Visage ${i + 1}`} className="h-32 w-32 rounded-2xl object-cover" />
                ) : null}
                <ItemPhoto
                  name={f.name.trim()}
                  label={f.image ? "Changer l'image" : 'Image'}
                  uploading={f.busy}
                  onPick={(blob) => void upload(f.rowId, blob)}
                  onBusy={(b) => patchFace(f.rowId, { fetching: b })}
                />
                {f.busy ? <p role="status" className="text-sm">Envoi de l&apos;image…</p> : null}
                {f.error ? <p role="alert" className="text-sm text-red-300">{f.error}</p> : null}
                <button type="button" className={`${small} w-fit`} disabled={faces.length <= MIN_FACES}
                  onClick={() => setFaces((xs) => xs.filter((x) => x.rowId !== f.rowId))}>Retirer</button>
              </fieldset>
            ))}
            <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={faces.length >= MAX_FACES}
              onClick={() => setFaces((xs) => [...xs, emptyFace()])}>Ajouter un visage</button>
            <p className="text-sm text-cream/70">{filledFaces.length} visage{filledFaces.length > 1 ? 's' : ''} (de 4 à 30). Les cases entièrement vides sont ignorées.</p>
          </>
        ) : null}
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
