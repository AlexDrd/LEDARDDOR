'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { validateQuestionContent } from '../registry'
import { btn, field } from '@/components/AtelierShell'
import { deriveSwappedNames, frozenNames, shownAnswers, type Person, type SwapFaceContent } from './definition'
import { PersonStep } from './PersonStep'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'
import { RemakerStep } from './RemakerStep'
import { SwapPairs } from './SwapPairs'
import type { SwapPerson } from '@/lib/generate/swap-pairs'
import type { PersonCandidate } from '@/server/people'

type Names = [string, string]

const FIELD_LABELS: [string, string][] = [
  ['personA', 'Personne A (au moins un prénom ou un nom)'], ['personB', 'Personne B (au moins un prénom ou un nom)'],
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
  // Un nom inversé modifié à la main est gelé (null = encore calculé) ; à la réouverture, seuls les noms corrigés à la main le restent.
  const [edited, setEdited] = useState<[string | null, string | null]>(initial ? frozenNames(initial) : [null, null])
  const [swap1, setSwap1] = useState(initial?.swapImages[0] ?? '')
  const [swap2, setSwap2] = useState(initial?.swapImages[1] ?? '')
  const [orig1, setOrig1] = useState(initial?.originalImages[0] ?? '')
  const [orig2, setOrig2] = useState(initial?.originalImages[1] ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  // Duo choisi parmi les propositions : appliqué à A et B comme un choix dans les suggestions.
  const [presets, setPresets] = useState<{ key: number; a: PersonCandidate; b: PersonCandidate } | null>(null)

  const candidate = (p: SwapPerson): PersonCandidate => ({
    title: p.name, description: '', thumbUrl: p.image, image: p.file, firstName: p.first, lastName: p.last,
  })
  /** « Choisir » un duo : nouvelles personnes, anciennes photos et images échangées retirées, noms inversés recalculés. */
  function chooseDuo(pa: SwapPerson, pb: SwapPerson) {
    setOrig1('')
    setOrig2('')
    setSwap1('')
    setSwap2('')
    setEdited([null, null])
    setPresets((prev) => ({ key: (prev?.key ?? 0) + 1, a: candidate(pa), b: candidate(pb) }))
  }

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
        <SwapPairs questionId={questionId} onChoose={chooseDuo} />
        <div className="grid gap-6 sm:grid-cols-2">
          <PersonStep label="Personne A" person={a} onPerson={setA} photo={orig1} onPhoto={setOrig1}
            preset={presets ? { key: presets.key, candidate: presets.a } : undefined} />
          <PersonStep label="Personne B" person={b} onPerson={setB} photo={orig2} onPhoto={setOrig2}
            preset={presets ? { key: presets.key, candidate: presets.b } : undefined} />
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
            <div key={i} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-baseline gap-2">
                <label htmlFor={`swapped-${i}`}>Nom inversé {i === 0 ? 'A' : 'B'}{edited[i] === null ? ' (calculé)' : ' (corrigé à la main)'}</label>
                {edited[i] !== null ? (
                  <button type="button" className="text-sm underline" onClick={() => setEdited(i === 0 ? [null, edited[1]] : [edited[0], null])}>Recalculer</button>
                ) : null}
              </span>
              <input id={`swapped-${i}`} value={swappedNames[i]} onChange={(e) => setEdited(i === 0 ? [e.target.value, edited[1]] : [edited[0], e.target.value])} className={field} />
            </div>
          ))}
        </div>
        {a.aliases?.length || b.aliases?.length ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-white/5 p-3">
            <p className="text-sm text-cream/70">Réponses acceptées (majuscules, accents et ordre des mots libres) :</p>
            <ul className="flex flex-wrap gap-2">
              {shownAnswers(content).map((t) => <li key={t} className="rounded-full bg-white/10 px-3 py-1 text-sm">{t}</li>)}
            </ul>
          </div>
        ) : null}
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="swap-face" content={content} points={pointsText} />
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
