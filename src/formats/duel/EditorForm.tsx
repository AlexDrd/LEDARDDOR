'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { requestReplace } from '@/client/generate'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { CALC_LEVELS, calcAt, calcLevelOf, pickCalcs, type CalcLevel } from '@/lib/generate/calculs'
import { validateQuestionContent } from '../registry'
import { ItemPhoto } from '../shared/ItemPhoto'
import { NameSearch } from '../shared/NameSearch'
import { normalizeAnswer } from '@/lib/matching'
import { reshuffle } from '@/lib/generate/random'
import { defaultPoints } from '@/lib/default-points'
import type { EditorProps } from '../types'
import { CALC_COUNT, CALC_TARGET, type DuelContent } from './definition'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'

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

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo, origin }: EditorProps<DuelContent>) {
  const router = useRouter()
  const [variant, setVariant] = useState<Variant>(initial?.variant ?? 'orthographe')
  // Nouvelle question : 3 vies, ou 4 bonnes réponses pour gagner au calcul mental (BO7), tant qu'on ne les change pas.
  const [ownLives, setOwnLives] = useState<string | null>(initial ? String(initial.lives) : null)
  const livesText = ownLives ?? String(variant === 'calcul' ? CALC_TARGET : 3)
  // Un brouillon par variante : changer de variante ne perd rien, seule la variante active est enregistrée.
  // Une ligne par mot, « mot | définition » (la définition est facultative).
  const [wordsText, setWordsText] = useState(initial?.variant === 'orthographe'
    ? initial.words.map((w, i) => (initial.defs?.[i]?.trim() ? `${w} | ${initial.defs[i].trim()}` : w)).join('\n')
    : '')
  const [calcs, setCalcs] = useState<CalcState[]>(() =>
    initial?.variant === 'calcul' && initial.calcs.length
      ? initial.calcs.map((c) => ({ rowId: rowId(), q: c.q, a: c.a }))
      : times(5, emptyCalc))
  const [wordQuery, setWordQuery] = useState('')
  const [calcLevels, setCalcLevels] = useState<CalcLevel[]>([])
  const [calcCount, setCalcCount] = useState(CALC_COUNT)
  const [faces, setFaces] = useState<FaceState[]>(() =>
    initial?.variant === 'visages' && initial.faces.length
      ? initial.faces.map((f) => ({ ...emptyFace(), name: f.name, image: f.image }))
      : times(8, emptyFace))
  const [secondsText, setSecondsText] = useState(String(initial?.variant === 'visages' ? initial.seconds : 30))
  const [note, setNote] = useState(initial?.note ?? '')
  // Nouvelle question : les points suivent la variante (Visages : 3) tant qu'on ne les change pas.
  const [ownPoints, setOwnPoints] = useState<string | null>(questionId ? String(initialPoints) : null)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  // Aussi verrou des « ↻ Changer » : un seul remplacement à la fois (deux tirages simultanés s'ignoreraient).
  const anyBusy = faces.some((f) => f.busy || f.fetching)
  const lines = wordsText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const bar = l.indexOf('|')
    return bar < 0 ? { word: l, def: '' } : { word: l.slice(0, bar).trim(), def: l.slice(bar + 1).trim() }
  })
  const words = lines.map((l) => l.word)
  const defs = lines.map((l) => l.def)
  const filledCalcs = calcs
    .map((c) => ({ q: c.q.trim(), a: c.a.trim() }))
    .filter((c) => c.q !== '' || c.a !== '')
  const filledFaces = faces.filter((f) => f.name.trim() !== '' || f.image !== '')

  const common = { lives: Number(livesText.trim()), ...(note.trim() ? { note: note.trim() } : {}) }
  const pointsText = ownPoints ?? String(defaultPoints('duel', { variant }))
  const content: DuelContent =
    variant === 'orthographe' ? { variant, ...common, words, ...(defs.some(Boolean) ? { defs } : {}) }
    : variant === 'calcul' ? { variant, ...common, calcs: filledCalcs }
    : { variant, ...common, seconds: Number(secondsText.trim()), faces: filledFaces.map((f) => ({ name: f.name.trim(), image: f.image })) }

  /** Modifie une case par son identifiant stable (jamais par index : sûr pendant un envoi). */
  function patchFace(id: string, change: Partial<FaceState>) {
    setFaces((xs) => xs.map((x) => (x.rowId === id ? { ...x, ...change } : x)))
  }
  /** Mot choisi dans la recherche : ajouté en fin de liste avec sa définition (sauf s'il y est déjà). */
  function addWord(word: string, def: string) {
    setWordQuery('')
    if (words.some((w) => normalizeAnswer(w) === normalizeAnswer(word))) return
    setWordsText((t) => `${t.trimEnd()}${t.trim() ? '\n' : ''}${word} | ${def}`)
  }
  function patchCalc(id: string, change: Partial<CalcState>) {
    setCalcs((xs) => xs.map((x) => (x.rowId === id ? { ...x, ...change } : x)))
  }
  /** « Générer » : remplace la liste par des calculs des catégories cochées (toutes si aucune), en crescendo. */
  function generateCalcs() {
    if (filledCalcs.length > 0 && !window.confirm('Remplacer les calculs déjà saisis ?')) return
    setCalcs(pickCalcs({ levels: calcLevels, count: calcCount }, Math.random).map((c) => ({ rowId: rowId(), ...c })))
  }
  /** « Changer » un calcul : un autre de la même catégorie (reconnue d'après l'énoncé, « mixte » sinon). */
  function replaceCalc(id: string) {
    const row = calcs.find((c) => c.rowId === id)
    const level = calcLevelOf(row?.q ?? '') ?? 'mixtes'
    try {
      const next = calcAt(level, new Set(calcs.map((c) => c.q.trim())), Math.random)
      patchCalc(id, next)
    } catch {
      // Catégorie épuisée (très improbable) : la ligne reste telle quelle.
    }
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

  // Catégories choisies à la génération ; une grille rouverte tire parmi toutes.
  const categories = origin?.kind === 'visages' ? origin.categories : 'all'
  /** « Changer » : un autre visage connu, jamais déjà présent dans la grille ; `pick` : celui choisi dans la recherche. */
  async function replaceFace(id: string, pick?: string) {
    const replaced = faces.find((f) => f.rowId === id)?.name.trim() ?? ''
    patchFace(id, { fetching: true, error: null, ...(pick ? { name: pick } : {}) })
    try {
      const item = await requestReplace({
        kind: 'visages', categories, current: faces.map((f) => f.name.trim()).filter(Boolean), ...(replaced ? { replace: replaced } : {}),
        ...(pick ? { pick } : {}),
      })
      if ('image' in item && 'name' in item) patchFace(id, { name: item.name, image: item.image, fetching: false })
      else patchFace(id, { fetching: false, error: 'Aucun autre visage disponible.' })
    } catch (e) {
      patchFace(id, { fetching: false, error: userMessage(e, 'Aucun autre visage disponible.') })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    const errs: string[] = []
    const maxLives = variant === 'calcul' ? 10 : 5
    if (livesText.trim() === '' || !Number.isInteger(content.lives) || content.lives < 1 || content.lives > maxLives) {
      errs.push(variant === 'calcul' ? 'Bonnes réponses pour gagner : entier entre 1 et 10.' : 'Vies : entier entre 1 et 5.')
    }
    if (variant === 'orthographe') {
      if (words.length < 1 || words.length > 60) errs.push('Mots : de 1 à 60 attendus.')
      words.forEach((w, i) => { if (w.length < 1 || w.length > 60) errs.push(`Mot ${i + 1} : de 1 à 60 caractères.`) })
      defs.forEach((d, i) => { if (d.length > 200) errs.push(`Définition ${i + 1} : 200 caractères au plus.`) })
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
      const saved = await saveQuestion({ id: questionId, themeId, format: 'duel', content, points })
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
        <h2 className={h2}>1. Le type de duel</h2>
        <label className="flex flex-col gap-1">Variante
          <select value={variant} onChange={(e) => setVariant(e.target.value as Variant)} className={field}>
            {VARIANTS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
        <p className="text-sm text-cream/70">Changer de variante garde vos saisies en mémoire, mais seule la variante choisie est enregistrée.</p>
        {variant === 'visages' ? (
          <p className="text-sm text-cream/70">Une seule vie : la première équipe qui se trompe (ou ne répond pas dans le temps) a perdu.</p>
        ) : (
          <label className="flex flex-col gap-1">{variant === 'calcul' ? 'Bonnes réponses pour gagner' : 'Vies par équipe'}
            <input type="number" min={1} max={variant === 'calcul' ? 10 : 5} value={livesText} onChange={(e) => setOwnLives(e.target.value)} className={`${field} w-28`} />
            {variant === 'calcul' ? <CalcRule calcs={filledCalcs.length} target={Number(livesText)} /> : null}
          </label>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Le contenu</h2>
        {variant === 'orthographe' ? (
          <>
            <label className="flex flex-col gap-1">Ajouter un mot de la base (avec sa définition)
              <NameSearch questionId={questionId} value={wordQuery} onChange={setWordQuery} onPick={(r) => addWord(r.name, r.detail)} kind="mot" className={field}
                placeholder="Tape le début d’un mot : chrysanthème, cirrhose…" />
            </label>
            <label className="flex flex-col gap-1">Mots (un par ligne ; définition facultative après une barre : « cirrhose | maladie du foie »)
              <textarea value={wordsText} onChange={(e) => setWordsText(e.target.value)} className={field} rows={10} />
            </label>
            <p className="text-sm text-cream/70" aria-live="polite">{words.length} {words.length > 1 ? 'mots' : 'mot'} · {defs.filter(Boolean).length} définition{defs.filter(Boolean).length > 1 ? 's' : ''}</p>
          </>
        ) : null}

        {variant === 'calcul' ? (
          <>
            <div className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4">
              <p className="text-sm tracking-[0.3em] text-gold-light">✨ GÉNÉRER DES CALCULS</p>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm text-cream/70">Catégories (aucune cochée = toutes, du plus simple au plus dur ; résultat entre 0 et 5 000)</legend>
                {CALC_LEVELS.map((l) => (
                  <label key={l.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={calcLevels.includes(l.id)} className="h-5 w-5 accent-[#C9A24B]"
                      onChange={() => setCalcLevels((xs) => (xs.includes(l.id) ? xs.filter((x) => x !== l.id) : [...xs, l.id]))} />
                    {l.label}
                  </label>
                ))}
              </fieldset>
              <label className="flex items-center gap-2 text-sm">Nombre de calculs
                <select value={calcCount} onChange={(e) => setCalcCount(Number(e.target.value))} className={`${field} w-24`}>
                  {[5, 7, 9, 11, 15, 20, 30, 40].map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </label>
              <button type="button" className={`${btn} w-fit`} onClick={generateCalcs}>Générer</button>
              <p className="text-xs text-cream/60">Tout reste modifiable ; « ↻ Changer » sur une ligne donne un autre calcul de la même catégorie.</p>
            </div>
            {calcs.map((c, i) => (
              <fieldset key={c.rowId} className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3">
                <legend className="px-2 font-bold">Ligne {i + 1}</legend>
                <label className="flex flex-col gap-1">Calcul
                  <input value={c.q} onChange={(e) => patchCalc(c.rowId, { q: e.target.value })} className={field} placeholder="ex. 7 × 8" />
                </label>
                <label className="flex flex-col gap-1">Résultat
                  <input value={c.a} onChange={(e) => patchCalc(c.rowId, { a: e.target.value })} className={field} placeholder="ex. 56 ou 3,5" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={small} onClick={() => replaceCalc(c.rowId)}>↻ Changer</button>
                  <button type="button" className={small} onClick={() => setCalcs((xs) => xs.filter((x) => x.rowId !== c.rowId))}>Retirer</button>
                </div>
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
                  <NameSearch questionId={questionId} value={f.name} onChange={(name) => patchFace(f.rowId, { name })} onPick={(r) => void replaceFace(f.rowId, r.name)}
                    kind="visage" className={field} busy={f.fetching} disabled={f.fetching} placeholder="Tape un nom : la photo vient de la base" />
                </label>
                {f.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(f.image)} alt={f.name || `Visage ${i + 1}`} className="h-32 w-32 rounded-2xl object-cover object-[50%_15%]" />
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
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={small} disabled={anyBusy} onClick={() => void replaceFace(f.rowId)}>
                    {f.fetching ? 'Recherche…' : '↻ Changer'}
                  </button>
                  <button type="button" className={small} disabled={faces.length <= MIN_FACES}
                    onClick={() => setFaces((xs) => xs.filter((x) => x.rowId !== f.rowId))}>Retirer</button>
                </div>
              </fieldset>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${btn} w-fit disabled:opacity-40`} disabled={faces.length >= MAX_FACES}
                onClick={() => setFaces((xs) => [...xs, emptyFace()])}>Ajouter un visage</button>
              <button type="button" className={`${small} w-fit`} disabled={anyBusy || filledFaces.length < 2}
                title="Mélange l’ordre des visages déjà remplis (les cases vides restent à la fin)"
                onClick={() => setFaces((xs) => reshuffle(xs, (f) => f.name.trim() !== '' || f.image !== '', Math.random))}>
                🔀 Mélanger l&apos;ordre
              </button>
            </div>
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
          <input type="number" min={0} value={pointsText} onChange={(e) => setOwnPoints(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="duel" content={content} points={pointsText} />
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

/** Calcul mental : la règle telle qu'elle se jouera (7 calculs, la première à 4 : un BO7). */
function CalcRule({ calcs, target }: { calcs: number; target: number }) {
  if (!Number.isInteger(target) || target < 1) return null
  const bo = 2 * target - 1
  return (
    <span className="text-sm text-cream/70">
      La première équipe à {target} bonne{target > 1 ? 's' : ''} réponse{target > 1 ? 's' : ''} gagne
      {calcs > 0 ? ` (${calcs} calcul${calcs > 1 ? 's' : ''})` : ''}.
      {calcs > 0 && calcs < bo ? ` Prévois au moins ${bo} calculs pour un BO${bo}.` : ''}
      {' '}Calculs épuisés : l&apos;équipe en tête gagne ; à égalité, un calcul décisif s&apos;ajoute depuis la télécommande.
    </span>
  )
}
