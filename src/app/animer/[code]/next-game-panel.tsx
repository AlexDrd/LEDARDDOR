'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

/**
 * Télécommande, partie terminée : enchaîner sur un autre quiz (mêmes équipes, mêmes joueurs ; la télé et les
 * téléphones suivent d'eux-mêmes) ou revenir au menu de l'animateur.
 */
export function NextGamePanel({ code, nextCode }: { code: string; nextCode: string | null }) {
  const router = useRouter()
  const [quizzes, setQuizzes] = useState<{ id: string; title: string }[] | null>(null)
  const [quizId, setQuizId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (nextCode) return
    let alive = true
    fetch('/api/host/quizzes', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { quizzes: { id: string; title: string }[] }) => {
        if (!alive) return
        setQuizzes(data.quizzes)
        setQuizId((cur) => cur || data.quizzes[0]?.id || '')
      })
      .catch(() => { if (alive) setError('Impossible de charger les quiz.') })
    return () => { alive = false }
  }, [nextCode])

  async function launch() {
    if (!quizId || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/host/games/${code}/next-game`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ quizId }),
      })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { code: string }
      router.push(`/animer/${data.code}`)
    } catch {
      setError('Impossible de lancer le quiz, réessayez.')
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Et maintenant ?">
      <p className="text-sm tracking-[0.3em] text-gold-light">🎬 ET MAINTENANT ?</p>
      {nextCode ? (
        <Link href={`/animer/${nextCode}`} className="gold-button flex min-h-16 items-center justify-center rounded-2xl text-xl font-bold">
          Aller à la partie suivante ({nextCode})
        </Link>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-cream/70">Quiz suivant</span>
            <select
              value={quizId}
              onChange={(e) => setQuizId(e.target.value)}
              disabled={!quizzes?.length || busy}
              className="min-h-14 rounded-2xl border-2 border-gold/60 bg-black/30 px-4 text-lg text-cream"
            >
              {quizzes === null ? <option>Chargement…</option> : null}
              {quizzes?.map((q) => <option key={q.id} value={q.id} className="bg-velvet">{q.title}</option>)}
            </select>
          </label>
          <button
            type="button"
            disabled={!quizId || busy}
            onClick={() => void launch()}
            className="gold-button flex min-h-16 flex-col items-center justify-center rounded-2xl px-3 text-xl font-bold disabled:opacity-50 active:brightness-90"
          >
            {busy ? 'Lancement…' : 'Lancer ce quiz'}
            <span className="text-xs font-semibold opacity-80">Mêmes équipes et joueurs · la télé suit toute seule</span>
          </button>
        </>
      )}
      {error ? <p role="alert" className="text-center text-base text-red-300">{error}</p> : null}
      <Link href="/animer" className="min-h-12 rounded-2xl border-2 border-white/40 py-3 text-center text-base font-bold">
        Retour au menu
      </Link>
    </section>
  )
}
