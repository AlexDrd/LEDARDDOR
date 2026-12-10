'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Bouton « Supprimer » d'une ligne de la liste de l'atelier (thème, quiz) : confirmation, action serveur, rafraîchissement. */
export function DeleteListButton({ id, label, confirmText, action }: {
  id: string
  /** pour les lecteurs d'écran : « Supprimer le thème Démo » */
  label: string
  confirmText: string
  action: (id: string) => Promise<void>
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function onClick() {
    if (!window.confirm(confirmText)) return
    setBusy(true)
    setError(null)
    try {
      await action(id)
      router.refresh()
    } catch {
      setError('Suppression impossible, réessayez.')
      setBusy(false)
    }
  }
  return (
    <>
      {error ? <span role="alert" className="text-sm text-red-300">{error}</span> : null}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label={label}
        className="min-h-14 shrink-0 rounded-2xl bg-red-500/30 px-4 text-sm active:bg-red-500/50 disabled:opacity-50"
      >
        {busy ? '…' : 'Supprimer'}
      </button>
    </>
  )
}
