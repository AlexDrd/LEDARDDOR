'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Ferme une ou plusieurs parties en cours (abandonnées ou de test) après confirmation, puis rafraîchit la liste. */
export function CloseGameButton({ codes, label = 'Fermer', className = '' }: { codes: string[]; label?: string; className?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function close() {
    const what = codes.length > 1 ? `ces ${codes.length} parties` : `la partie ${codes[0]}`
    if (!window.confirm(`Fermer ${what} ? La télé et les joueurs verront « soirée fermée », sans remise du Dard d’Or.`)) return
    setBusy(true)
    setFailed(false)
    try {
      for (const code of codes) {
        const res = await fetch(`/api/host/games/${code}/action`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'close' }),
        })
        if (!res.ok) throw new Error(String(res.status))
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
      router.refresh() // même après un échec partiel : la liste montre ce qui a été fermé
    }
  }

  return (
    <button
      type="button"
      onClick={close}
      disabled={busy}
      aria-label={codes.length === 1 && label === 'Fermer' ? `Fermer la partie ${codes[0]}` : undefined}
      className={`rounded-full border border-cream/30 px-4 py-2 text-sm text-cream/80 active:bg-black/30 disabled:opacity-40 ${className}`}
    >
      {failed ? 'Échec, réessayer' : busy ? 'Fermeture…' : label}
    </button>
  )
}
