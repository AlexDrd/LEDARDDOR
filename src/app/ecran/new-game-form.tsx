'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

const COLORS = ['#E63946', '#1D7BF2', '#2BB673', '#F4A300']

export function NewGameForm({ quizzes }: { quizzes: { id: string; title: string }[] }) {
  const router = useRouter()
  const [quizId, setQuizId] = useState(quizzes[0]?.id ?? '')
  const [names, setNames] = useState(['Équipe 1', 'Équipe 2', 'Équipe 3', 'Équipe 4'])
  const [count, setCount] = useState(2)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/host/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizId,
          teams: names.slice(0, count).map((n, i) => ({ name: n.trim() || `Équipe ${i + 1}`, color: COLORS[i] })),
        }),
      })
      if (!res.ok) throw new Error('create')
      const { code } = (await res.json()) as { code: string }
      router.push(`/ecran/${code}`)
    } catch {
      setError('Impossible de créer la partie, réessayez.')
      setBusy(false)
    }
  }

  if (quizzes.length === 0) return <p className="text-xl">Aucun quiz disponible.</p>

  return (
    <form onSubmit={submit} className="flex w-full max-w-lg flex-col gap-5">
      <label htmlFor="quiz" className="text-lg">Quiz</label>
      <select id="quiz" value={quizId} onChange={(e) => setQuizId(e.target.value)} className="rounded-2xl bg-[#2a3d4a] px-4 py-3 text-lg">
        {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
      </select>
      <label htmlFor="count" className="text-lg">Nombre d&apos;équipes</label>
      <select id="count" value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-2xl bg-[#2a3d4a] px-4 py-3 text-lg">
        {[2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      {names.slice(0, count).map((n, i) => (
        <div key={i} className="flex items-center gap-3">
          <span aria-hidden className="h-10 w-10 shrink-0 rounded-full" style={{ backgroundColor: COLORS[i] }} />
          <input
            aria-label={`Nom de l'équipe ${i + 1}`}
            value={n}
            maxLength={30}
            onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
            className="w-full rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-4 py-3 text-lg focus:outline-none"
          />
        </div>
      ))}
      {error ? <p role="alert" className="text-red-300">{error}</p> : null}
      <button type="submit" disabled={busy} className="rounded-2xl bg-[#B8864B] px-5 py-4 text-xl font-bold text-[#1F2F3A] disabled:opacity-50">
        Créer la partie
      </button>
    </form>
  )
}
