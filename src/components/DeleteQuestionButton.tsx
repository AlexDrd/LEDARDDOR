'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { deleteQuestion } from '@/app/atelier/actions'

export function DeleteQuestionButton({ id }: { id: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function onClick() {
    if (!window.confirm('Supprimer cette question (elle sera aussi retirée des quiz) ?')) return
    setBusy(true)
    try {
      await deleteQuestion(id)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={onClick} disabled={busy} className="rounded-xl bg-red-500/30 px-3 py-2 text-sm">
      Supprimer
    </button>
  )
}
