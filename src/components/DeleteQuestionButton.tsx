'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { deleteQuestion } from '@/app/atelier/actions'

export function DeleteQuestionButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function onClick() {
    if (!window.confirm('Supprimer cette question (elle sera aussi retirée des quiz) ?')) return
    setBusy(true)
    setError(null)
    try {
      await deleteQuestion(id)
      router.refresh()
    } catch {
      setError('Suppression impossible, réessayez.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {error ? <span role="alert" className="text-sm text-red-300">{error}</span> : null}
      {compact ? (
        <button type="button" onClick={onClick} disabled={busy} aria-label="Supprimer la question" title="Supprimer"
          className="shrink-0 rounded-lg px-2 py-1 text-sm text-cream/50 hover:bg-red-500/30 hover:text-cream disabled:opacity-40">
          ✕
        </button>
      ) : (
        <button type="button" onClick={onClick} disabled={busy} className="rounded-xl bg-red-500/30 px-3 py-2 text-sm">
          Supprimer
        </button>
      )}
    </>
  )
}
