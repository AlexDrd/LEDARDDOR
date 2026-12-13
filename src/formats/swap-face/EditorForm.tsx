'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { validateQuestionContent } from '../registry'
import { btn, field } from '@/components/AtelierShell'
import { deriveSwappedNames, type Person, type SwapFaceContent } from './definition'
import { PersonStep } from './PersonStep'
import { Preview } from './Preview'
import { RemakerStep } from './RemakerStep'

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

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo }: {
  themeId: string
  questionId?: string
  initial?: SwapFaceContent
  initialPoints?: number
  returnTo?: string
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
      const saved = await saveQuestion({ id: questionId, themeId, format: 'swap-face', content, points })
      router.push(afterSavePath({ returnTo, themeId, savedId: saved.id, created: !questionId }))
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setBusy(false)
    }
  }

  const h2 = 'text-xl font-bold'
  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. Les deux personnes</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <PersonStep label="Personne A" person={a} onPerson={setA} photo={orig1} onPhoto={setOrig1} />
          <PersonStep label="Personne B" person={b} onPerson={setB} photo={orig2} onPhoto={setOrig2} />
        </div>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>4. Le Swap Face dans Remaker</h2>
        <RemakerStep a={a} b={b} origA={orig1} origB={orig2} swap1={swap1} swap2={swap2} onSwap1={setSwap1} onSwap2={setSwap2} />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>5. Vérifier et enregistrer</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <label key={i} className="flex flex-col gap-1">
              Nom inversé {i === 0 ? 'A' : 'B'}{edited[i] === null ? ' (calculé)' : ''}
              <input value={swappedNames[i]} onChange={(e) => setEdited(i === 0 ? [e.target.value, edited[1]] : [edited[0], e.target.value])} className={field} />
            </label>
          ))}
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
      </section>
    </form>
  )
}
