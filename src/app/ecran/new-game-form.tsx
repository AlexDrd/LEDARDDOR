'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ColorSwatches } from '@/components/theme/ColorSwatches'
import { defaultTeamColors, textOn } from '@/lib/team-colors'

const field = 'w-full rounded-2xl border-2 border-gold/70 bg-black/25 px-5 py-3 text-xl text-cream focus:border-gold-light focus:outline-none'

export function NewGameForm({ quizzes }: { quizzes: { id: string; title: string }[] }) {
  const router = useRouter()
  const [quizId, setQuizId] = useState(quizzes[0]?.id ?? '')
  const [names, setNames] = useState(['Équipe 1', 'Équipe 2', 'Équipe 3', 'Équipe 4'])
  const [colors, setColors] = useState(defaultTeamColors(4))
  const [count, setCount] = useState(2)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Crée la soirée puis ouvre la télécommande (téléphone) ou l'écran télé (PC branché à la télé). */
  async function launch(target: 'animer' | 'ecran') {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/host/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizId,
          teams: names.slice(0, count).map((n, i) => ({ name: n.trim() || `Équipe ${i + 1}`, color: colors[i] })),
        }),
      })
      if (!res.ok) throw new Error('create')
      const { code } = (await res.json()) as { code: string }
      router.push(`/${target}/${code}`)
      // La page reste montée (<Activity>) : en y revenant (« Nouvelle soirée »), les boutons doivent être actifs.
      setBusy(false)
    } catch {
      setError('Impossible de créer la partie, réessayez.')
      setBusy(false)
    }
  }

  if (quizzes.length === 0) return <p className="text-xl">Aucun quiz disponible.</p>

  function submit(e: React.FormEvent) {
    e.preventDefault()
    void launch('animer')
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-3xl flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <label className="flex flex-col gap-2">
          <span className="text-sm tracking-[0.3em] text-gold-light">LE QUIZ</span>
          <select value={quizId} onChange={(e) => setQuizId(e.target.value)} className={field}>
            {quizzes.map((q) => <option key={q.id} value={q.id} className="bg-velvet">{q.title}</option>)}
          </select>
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-sm tracking-[0.3em] text-gold-light">ÉQUIPES</span>
          <div className="flex gap-2">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={count === n}
                onClick={() => setCount(n)}
                className={`h-14 w-14 rounded-2xl text-2xl font-bold ${count === n ? 'gold-button' : 'border-2 border-gold/60 text-cream'}`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="text-center font-display text-2xl tracking-widest gold-text">LES NOMMÉS</p>
      <div className="grid gap-4 md:grid-cols-2">
        {names.slice(0, count).map((n, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-3xl border border-gold/60 bg-black/20 p-4" style={{ borderTop: `10px solid ${colors[i]}` }}>
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-gold"
                style={{ backgroundColor: colors[i], color: textOn(colors[i]) }}
              >
                {i + 1}
              </span>
              <input
                aria-label={`Nom de l'équipe ${i + 1}`}
                value={n}
                maxLength={30}
                onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
                className={`${field} font-elegant italic`}
              />
            </div>
            <ColorSwatches
              value={colors[i]}
              taken={colors.slice(0, count).filter((_, j) => j !== i)}
              onChange={(hex) => setColors(colors.map((x, j) => (j === i ? hex : x)))}
            />
          </div>
        ))}
      </div>

      {error ? <p role="alert" className="text-center text-red-300">{error}</p> : null}
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <button type="submit" disabled={busy} className="gold-button w-full rounded-full px-8 py-5 text-2xl font-bold uppercase tracking-[0.12em] disabled:opacity-50">
          Lancer et piloter
        </button>
        <button type="button" disabled={busy} onClick={() => void launch('ecran')}
          className="w-full rounded-full border-2 border-gold/80 px-6 py-3 text-lg font-bold text-gold-light active:bg-gold/10 disabled:opacity-50">
          Lancer et afficher l&apos;écran ici
        </button>
        <p className="text-center text-sm text-cream/60">
          Sur ton téléphone : « Lancer et piloter ». Sur le PC branché à la télé : « afficher l&apos;écran ici ».
        </p>
      </div>
    </form>
  )
}
