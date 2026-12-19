'use client'

import { useState } from 'react'
import type { WheelConfig } from '@/lib/wheel'

/** Sur l'annonce d'un jeu, un joueur peut faire venir la roue à la télé pour son équipe (sauf si l'animateur l'a bloquée). */
export function WheelCall({ code, token, config, used, locked }: { code: string; token: string; config: WheelConfig; used: number; locked: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const left = Math.max(0, config.spins - used)

  async function call() {
    setBusy(true)
    setError(null)
    navigator.vibrate?.(40)
    try {
      const res = await fetch(`/api/games/${code}/wheel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, choice: 'open' }),
      })
      if (!res.ok) throw new Error('wheel')
      const { done } = (await res.json()) as { done: boolean }
      if (!done) setError('Trop tard, ce n’est plus le moment !')
    } catch {
      setError('Envoi impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  if (locked) return <p className="text-sm text-cream/60">🔒 L&apos;animateur a bloqué la roue.</p>
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-2 text-center">
      <button
        type="button"
        disabled={busy}
        onClick={() => void call()}
        className="gold-button min-h-16 w-full rounded-full px-6 text-xl font-bold uppercase tracking-[0.08em] disabled:opacity-50 active:scale-95"
      >
        {config.texts.call}
      </button>
      <p className="text-sm text-cream/70">{left} tour{left > 1 ? 's' : ''} restant{left > 1 ? 's' : ''} pour ton équipe</p>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
