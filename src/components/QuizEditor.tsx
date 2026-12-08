'use client'

import { useState } from 'react'
import { setQuizItems } from '@/app/atelier/actions'
import { requestDrapeauxPage } from '@/client/generate'
import type { ItemKind } from '@/engine/types'
import { btn, field } from './AtelierShell'

export interface QuestionChoice { id: string; theme: string; label: string }
type Item = { kind: ItemKind; questionId?: string; label?: string }

export function QuizEditor({ quizId, initialItems, choices }: { quizId: string; initialItems: Item[]; choices: QuestionChoice[] }) {
  const [items, setItems] = useState<Item[]>(initialItems)
  const [pick, setPick] = useState(choices[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Questions créées ici (page de drapeaux) : absentes de `choices`, venu du serveur au chargement.
  const [created, setCreated] = useState<QuestionChoice[]>([])
  const [flagBusy, setFlagBusy] = useState(false)
  const [flagError, setFlagError] = useState<string | null>(null)
  const byId = new Map([...choices, ...created].map((c) => [c.id, c]))

  const edit = (next: Item[]) => { setItems(next); setStatus(null) }
  function move(i: number, d: -1 | 1) {
    const j = i + d
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j], next[i]]
    edit(next)
  }

  /** Crée 6 questions Drapeaux inédites et les ajoute à la fin (à enregistrer comme le reste). */
  async function addFlagPage() {
    setFlagBusy(true)
    setFlagError(null)
    try {
      const { questionIds, countries } = await requestDrapeauxPage()
      setCreated((xs) => [...xs, ...questionIds.map((id, k) => ({ id, theme: 'Drapeaux', label: `Drapeaux : ${countries[k] ?? ''}` }))])
      // Mise à jour fonctionnelle : ce que l'animateur a modifié pendant la génération est conservé.
      setItems((xs) => [...xs, ...questionIds.map((questionId) => ({ kind: 'question' as const, questionId }))])
      setStatus(null)
    } catch (e) {
      setFlagError(e instanceof Error ? e.message : 'Génération impossible, réessaie.')
    } finally {
      setFlagBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setStatus(null)
    try {
      await setQuizItems(quizId, items)
      setStatus('Quiz enregistré.')
    } catch {
      setStatus('Enregistrement impossible, réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const describe = (it: Item) =>
    it.kind === 'question' ? (byId.get(it.questionId ?? '')?.label ?? 'Question supprimée')
      : it.kind === 'scores' ? 'Pause Scores' : `Titre : ${it.label ?? ''}`

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex flex-col gap-2">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3">
            <span className="w-8 text-gold">{i + 1}.</span>
            <span className="flex-1">{describe(it)}</span>
            <button type="button" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)} className="min-h-10 min-w-10 rounded-xl bg-white/10 disabled:opacity-30">↑</button>
            <button type="button" aria-label="Descendre" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="min-h-10 min-w-10 rounded-xl bg-white/10 disabled:opacity-30">↓</button>
            <button type="button" aria-label="Retirer" onClick={() => edit(items.filter((_, k) => k !== i))} className="min-h-10 min-w-10 rounded-xl bg-red-500/30">✕</button>
          </li>
        ))}
        {items.length === 0 ? <li className="text-cream/70">Quiz vide : ajoutez des éléments ci-dessous.</li> : null}
      </ol>

      <div className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4">
        <div className="flex gap-2">
          <select aria-label="Question" value={pick} onChange={(e) => setPick(e.target.value)} className={`${field} flex-1`}>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.theme} — {c.label}</option>)}
          </select>
          <button type="button" disabled={!pick} onClick={() => edit([...items, { kind: 'question', questionId: pick }])} className={btn}>Ajouter la question</button>
        </div>
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Texte du titre" aria-label="Texte du titre" className={`${field} flex-1`} />
          <button type="button" disabled={!title.trim()} onClick={() => { edit([...items, { kind: 'title', label: title.trim() }]); setTitle('') }} className={btn}>Ajouter un titre</button>
        </div>
        <button type="button" onClick={() => edit([...items, { kind: 'scores', label: 'Scores' }])} className={`${btn} self-start`}>Ajouter une pause Scores</button>
        <button type="button" disabled={flagBusy} onClick={() => void addFlagPage()} className={`${btn} self-start disabled:opacity-50`}>
          {flagBusy ? 'Génération des drapeaux…' : '✨ Ajouter une page de 6 drapeaux'}
        </button>
        <p className="text-xs text-cream/60">6 pays absents de vos questions, rangés dans le thème « Drapeaux » ; pensez à enregistrer le quiz.</p>
        {flagError ? <p role="alert" className="text-sm text-red-300">{flagError}</p> : null}
      </div>

      <div className="flex items-center gap-4">
        <button type="button" onClick={save} disabled={busy} className={btn}>Enregistrer</button>
        {status ? <p role="status">{status}</p> : null}
      </div>
    </div>
  )
}
