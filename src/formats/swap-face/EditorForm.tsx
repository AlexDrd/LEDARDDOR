'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { validateQuestionContent } from '../registry'
import { btn, field } from '@/components/AtelierShell'
import { deriveSwappedNames, type Person, type SwapFaceContent } from './definition'
import { ImageDrop } from './ImageDrop'
import { Preview } from './Preview'

type Names = [string, string]

const FIELD_LABELS: [string, string][] = [
  ['personA', 'Personne A (prénom et nom)'], ['personB', 'Personne B (prénom et nom)'],
  ['swappedNames', 'Noms inversés'], ['swapImages', 'Image échangée'], ['originalImages', 'Photos originales (A et B)'],
]
/** Messages zod (chemin : message) -> phrases françaises, dédoublonnées. */
const frenchErrors = (errs: string[]) => [...new Set(errs.map((e) => {
  const label = FIELD_LABELS.find(([k]) => e.startsWith(k))?.[1]
  return label ? `${label} : à renseigner.` : 'Contenu invalide.'
}))]

export function EditorForm({ themeId, questionId, initial, initialPoints = 1 }: {
  themeId: string
  questionId?: string
  initial?: SwapFaceContent
  initialPoints?: number
}) {
  const router = useRouter()
  const [a, setA] = useState<Person>(initial?.personA ?? { first: '', last: '' })
  const [b, setB] = useState<Person>(initial?.personB ?? { first: '', last: '' })
  // Un nom inversé modifié à la main est gelé (null = encore calculé).
  const [edited, setEdited] = useState<[string | null, string | null]>(initial ? [...initial.swappedNames] : [null, null])
  const [swap1, setSwap1] = useState(initial?.swapImages[0] ?? '')
  const [swap2, setSwap2] = useState(initial?.swapImages[1] ?? '')
  const [orig1, setOrig1] = useState(initial?.originalImages[0] ?? '')
  const [orig2, setOrig2] = useState(initial?.originalImages[1] ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const derived = deriveSwappedNames(a, b)
  const swappedNames: Names = [edited[0] ?? derived[0], edited[1] ?? derived[1]]
  const content: SwapFaceContent = {
    personA: a, personB: b, swappedNames,
    swapImages: [swap1, swap2].filter(Boolean),
    originalImages: [orig1, orig2],
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) return setErrors(['Points : entier positif ou nul attendu.'])
    const v = validateQuestionContent('swap-face', content)
    if (!v.ok) return setErrors(frenchErrors(v.errors))
    setBusy(true)
    setErrors([])
    try {
      await saveQuestion({ id: questionId, themeId, format: 'swap-face', content, points })
      router.push(`/atelier/themes/${themeId}`)
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setBusy(false)
    }
  }

  const person = (label: string, p: Person, set: (p: Person) => void) => (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-bold">{label}</legend>
      <input aria-label={`Prénom de ${label}`} placeholder="Prénom" value={p.first} onChange={(e) => set({ ...p, first: e.target.value })} className={field} />
      <input aria-label={`Nom de ${label}`} placeholder="Nom" value={p.last} onChange={(e) => set({ ...p, last: e.target.value })} className={field} />
    </fieldset>
  )

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">{person('Personne A', a, setA)}{person('Personne B', b, setB)}</div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <label key={i} className="flex flex-col gap-1">
            Nom inversé {i === 0 ? 'A' : 'B'}{edited[i] === null ? ' (calculé)' : ''}
            <input value={swappedNames[i]} onChange={(e) => setEdited(i === 0 ? [e.target.value, edited[1]] : [edited[0], e.target.value])} className={field} />
          </label>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ImageDrop label="Image échangée 1" path={swap1} onChange={setSwap1} />
        <ImageDrop label="Image échangée 2 (facultative)" path={swap2} onChange={setSwap2} />
        <ImageDrop label="Photo originale de A" path={orig1} onChange={setOrig1} />
        <ImageDrop label="Photo originale de B" path={orig2} onChange={setOrig2} />
      </div>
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
      <button type="submit" disabled={busy} className={btn}>Enregistrer la question</button>
    </form>
  )
}
