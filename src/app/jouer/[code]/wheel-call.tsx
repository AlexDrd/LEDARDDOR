'use client'

import { Fragment, useState } from 'react'
import { MiniWheel } from '@/components/JokerWheel'
import { TeamName } from '@/components/TeamName'
import type { TeamView } from '@/engine/snapshot'
import type { WheelConfig } from '@/lib/wheel'

/** Texte de l'Atelier : un 🎡 écrit dedans devient la roue de l'organisateur en vignette. */
export function WheelText({ text, config }: { text: string; config: WheelConfig }) {
  return text.split('🎡').map((part, i) => <Fragment key={i}>{i > 0 ? <MiniWheel config={config} className="-my-1 w-8 align-middle" /> : null}{part}</Fragment>)
}

/** Sur l'annonce d'un jeu, un joueur peut faire venir la roue à la télé pour son équipe (sauf si l'animateur l'a bloquée). */
export function WheelCall({ code, token, config, used, locked, others = [] }: {
  code: string
  token: string
  config: WheelConfig
  used: number
  locked: boolean
  /** Les autres équipes et leurs tours restants. */
  others?: { team: TeamView; left: number }[]
}) {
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
        className="gold-button flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-[2rem] px-6 py-3 disabled:opacity-50 active:scale-95"
      >
        <span className="text-xl font-bold uppercase leading-tight tracking-[0.08em]"><WheelText config={config} text={config.texts.call} /></span>
        <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-base font-bold">
          {/* Un jeton par tour ; ceux déjà joués restent en creux. */}
          {config.spins > 1 && config.spins <= 5 ? (
            <span aria-hidden className="flex gap-1 rounded-full bg-velvet px-2 py-1">
              {Array.from({ length: config.spins }, (_, i) => <MiniWheel key={i} config={config} className={`w-8 ${i < left ? '' : 'opacity-30 grayscale'}`} />)}
            </span>
          ) : null}
          {left > 1 ? `Encore ${left} à lancer` : 'La dernière !'}
        </span>
      </button>
      {others.length > 0 ? (
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-cream/80">
          {others.map(({ team, left: n }) => <span key={team.id}><TeamName team={team} /> {n > 0 ? <><MiniWheel config={config} className="w-7 align-middle" /> ×{n}</> : 'plus de roue'}</span>)}
        </p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}

/** Toujours sous les yeux, à côté du nom de l'équipe : les tours de roue qu'il lui reste à lancer. */
export function SpinsLeft({ left, config }: { left: number; config: WheelConfig }) {
  return (
    <span
      aria-label={left > 0 ? `${left} tour${left > 1 ? 's' : ''} de roue à lancer` : 'Plus de tour de roue'}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[clamp(0.8rem,4vw,1rem)] font-bold leading-tight ${left > 0 ? 'bg-gold/20 text-gold-light shadow-[0_0_0_2px_#C9A24B]' : 'bg-white/5 text-cream/50'}`}
    >
      <MiniWheel config={config} className={`-my-1.5 -ml-1.5 w-8 ${left > 0 ? '' : 'opacity-50 grayscale'}`} />
      <span aria-hidden className="tabular-nums">×{left}</span>
    </span>
  )
}
