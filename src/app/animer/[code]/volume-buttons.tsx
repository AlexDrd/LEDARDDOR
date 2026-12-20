'use client'

import { useState } from 'react'
import { MAX_VOLUME, VOLUME_STEP } from '@/lib/ambiance'

/**
 * Volume de 0 à 200 % : on fait glisser, ou − et +. Envoyé quand on lâche ; la télé suit tout de suite, même pendant qu'un son joue.
 * `what` : ce qu'on règle, pour les lecteurs d'écran. `onChange` répond faux si l'envoi a échoué : le réglage revient à sa place.
 */
export function VolumeButtons({ what, volume, busy, onChange }: { what: string; volume: number; busy: boolean; onChange: (volume: number) => Promise<boolean> }) {
  // Position du doigt, gardée jusqu'à ce que le nouveau volume revienne du serveur.
  const [moved, setMoved] = useState<number | null>(null)
  const [seen, setSeen] = useState(volume)
  if (seen !== volume) {
    setSeen(volume)
    setMoved(null)
  }
  const shown = moved ?? volume
  const send = (next: number) => {
    if (next === volume) return setMoved(null)
    setMoved(next)
    void onChange(next).then((ok) => { if (!ok) setMoved(null) })
  }
  const drop = () => { if (moved !== null) send(moved) }
  const step = (by: number, label: string, sign: string) => {
    const next = Math.min(MAX_VOLUME, Math.max(0, shown + by))
    return (
      <button
        type="button"
        aria-label={label}
        disabled={busy || next === shown}
        onClick={() => send(next)}
        className="h-11 w-11 shrink-0 rounded-xl border border-gold/50 text-2xl font-bold leading-none text-gold-light disabled:opacity-30 active:scale-95"
      >
        {sign}
      </button>
    )
  }
  return (
    <div role="group" aria-label={`Volume : ${what}`} className="flex w-full items-center gap-2">
      {step(-VOLUME_STEP, `Baisser ${what}`, '−')}
      <span className="relative flex min-w-0 flex-1 items-center">
        {/* Repère du volume normal, au milieu. */}
        <span aria-hidden className="absolute left-1/2 h-5 w-0.5 -translate-x-1/2 rounded bg-cream/40" />
        <input
          type="range"
          min={0}
          max={MAX_VOLUME}
          step={VOLUME_STEP}
          value={shown}
          disabled={busy}
          aria-label={`Volume : ${what}`}
          aria-valuetext={`${shown} %`}
          onChange={(e) => setMoved(Number(e.target.value))}
          onPointerUp={drop}
          onKeyUp={drop}
          onBlur={drop}
          onPointerCancel={() => setMoved(null)}
          className="relative h-11 w-full min-w-0 touch-pan-y accent-[#C9A24B]"
        />
      </span>
      <span className="w-12 shrink-0 text-center text-sm font-bold tabular-nums text-gold-light">{shown}&nbsp;%</span>
      {step(VOLUME_STEP, `Monter ${what}`, '+')}
    </div>
  )
}
