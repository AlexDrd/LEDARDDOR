'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { btn, field } from '@/components/AtelierShell'
import { validateQuestionContent } from '../registry'
import { TestOnScreen } from '../shared/TestOnScreen'
import type { EditorProps } from '../types'
import { DEFAULT_PHOTOS, DEFAULT_SECONDS, MAX_PHOTOS, type CrossfitContent, type CrossfitPhoto } from './definition'
import { PhotoCard, type CardState } from './PhotoCard'
import { Preview } from './Preview'

/** `id` suit la carte quand on la monte ou la descend : elle garde sa photo et ses réglages. */
interface Slot { id: number; initial?: CrossfitPhoto; state: CardState }
const EMPTY: CardState = { value: null, missing: 'photo à ajouter', busy: false }
const small = 'min-h-10 rounded-xl bg-white/10 px-3 text-sm disabled:opacity-30'

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo }: EditorProps<CrossfitContent>) {
  const router = useRouter()
  const [slots, setSlots] = useState<Slot[]>(() => initial
    ? initial.photos.map((p, id) => ({ id, initial: p, state: { value: p, missing: null, busy: false } }))
    : Array.from({ length: DEFAULT_PHOTOS }, (_, id) => ({ id, state: EMPTY })))
  const [note, setNote] = useState(initial?.note ?? '')
  const [secondsText, setSecondsText] = useState(String(initial?.seconds ?? DEFAULT_SECONDS))
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const busy = slots.some((s) => s.state.busy)

  const ready = slots.flatMap((s) => (s.state.value && !s.state.busy ? [s.state.value] : []))
  const content: CrossfitContent = { photos: ready, seconds: Number(secondsText), ...(note.trim() ? { note: note.trim() } : {}) }
  const valid = validateQuestionContent('crossfit', content).ok ? content : null

  const setState = (id: number, state: CardState) => setSlots((all) => all.map((s) => (s.id === id ? { ...s, state } : s)))
  const add = () => setSlots((all) => [...all, { id: Math.max(-1, ...all.map((s) => s.id)) + 1, state: EMPTY }])
  const remove = (id: number) => setSlots((all) => all.filter((s) => s.id !== id))
  const move = (i: number, by: -1 | 1) => setSlots((all) => {
    const next = [...all]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    return next
  })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const points = Number(pointsText.trim())
    const seconds = Number(secondsText.trim())
    const errs = slots.flatMap((s, i) => (s.state.missing ? [`Photo ${i + 1} : ${s.state.missing}${s.state.missing.endsWith('?') ? '' : ' (ou retire-la)'}`] : []))
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) errs.push('Temps : entre 5 et 120 secondes.')
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) errs.push('Points : entier positif ou nul attendu.')
    if (errs.length) return setErrors(errs)
    if (!valid) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      const saved = await saveQuestion({ id: questionId, themeId, format: 'crossfit', content: valid, points })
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
        <h2 className={h2}>1. Les photos</h2>
        <p className="text-sm text-cream/80">
          Elles s&apos;enchaînent dans cet ordre : un vote, puis la photo entière, puis la suivante. Déplace le cadre doré et tire ses coins pour choisir le morceau montré pendant le vote.
          Toute personne qui a le lien d&apos;une photo peut l&apos;ouvrir : rien d&apos;explicite.
        </p>
        {slots.map((s, i) => (
          <PhotoCard key={s.id} title={`Photo ${i + 1}/${slots.length}`} initial={s.initial} onState={(state) => setState(s.id, state)}
            actions={slots.length > 1 ? (
              <>
                <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter la photo ${i + 1}`}>↑</button>
                <button type="button" className={small} disabled={i === slots.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre la photo ${i + 1}`}>↓</button>
                <button type="button" className={small} onClick={() => remove(s.id)}>Retirer</button>
              </>
            ) : null} />
        ))}
        {slots.length < MAX_PHOTOS ? <button type="button" onClick={add} className={`${small} w-fit`}>+ Ajouter une photo</button> : null}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Vérifier et enregistrer</h2>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1">Temps pour voter, par photo (secondes)
            <input type="number" min={5} max={120} value={secondsText} onChange={(e) => setSecondsText(e.target.value)} className={`${field} w-28`} />
          </label>
          <label className="flex flex-col gap-1">Points par photo
            <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
          </label>
        </div>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        {valid ? <><TestOnScreen format="crossfit" content={valid} points={pointsText} /><Preview content={valid} /></> : null}
        {errors.length > 0 ? (
          <ul role="alert" className="list-disc rounded-2xl bg-red-500/20 p-4 pl-8 text-red-200">
            {errors.map((m) => <li key={m}>{m}</li>)}
          </ul>
        ) : null}
        <button type="submit" disabled={saving || busy} className={btn}>Enregistrer la question</button>
      </section>
    </form>
  )
}
