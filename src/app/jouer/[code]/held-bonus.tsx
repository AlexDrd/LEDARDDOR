'use client'

import { useEffect } from 'react'
import { preloadAmbiance, usePicture } from '@/client/ambiance'
import type { HeldView } from '@/engine/snapshot'
import { wheelDiskSlot, wheelSlot } from '@/lib/ambiance'
import { KEEP_TEXT } from '@/lib/wheel'

/**
 * Bonus de la roue gardés par l'équipe du joueur : ils attendent leur jeu, puis s'allument pendant qu'il se joue.
 * `lives` : vies qu'il reste à l'équipe (duel en cours).
 */
export function HeldBonuses({ held, lives }: { held: HeldView[]; lives?: number }) {
  // Photos des cases, et elles seules.
  const cases = [...new Set(held.map((h) => h.case))].sort().join(',')
  useEffect(() => {
    if (cases) void preloadAmbiance(cases.split(',').flatMap((id) => [wheelDiskSlot(id), wheelSlot(id)]))
  }, [cases])
  if (held.length === 0) return null
  return (
    <ul aria-label="Vos bonus" className="flex w-full max-w-sm flex-col gap-2">
      {held.map((h) => <Held key={h.id} bonus={h} lives={lives} />)}
    </ul>
  )
}

function Held({ bonus: h, lives }: { bonus: HeldView; lives?: number }) {
  const disk = usePicture(wheelDiskSlot(h.case))
  const big = usePicture(wheelSlot(h.case))
  const picture = disk ?? big
  const { what, when } = KEEP_TEXT[h.keep]
  const malus = h.keep === 'vie-perdue'
  const look = !h.now ? 'border-gold/50 bg-black/30'
    : malus ? 'border-red-300 bg-red-950/70 shadow-[0_0_18px_rgba(252,165,165,0.45)]'
      : 'border-gold-light bg-gold/25 shadow-[0_0_18px_rgba(232,199,122,0.55)]'
  return (
    <li className={`flex items-center gap-3 rounded-2xl border-2 p-2 pr-3 text-left ${look}`}>
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={picture} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
      ) : <span aria-hidden className="flex size-14 shrink-0 items-center justify-center text-4xl leading-none">{disk === null && big === null ? h.emoji : null}</span>}
      <div className="min-w-0 flex-1">
        <p className="truncate font-elegant text-sm italic text-cream/75">{h.label}</p>
        <p className={`text-lg font-bold leading-tight ${malus ? 'text-red-200' : 'text-gold-light'}`}>{what}</p>
        {h.now ? (
          h.keep !== 'double' && lives !== undefined
            ? <p aria-label={`Vies restantes : ${lives}`} className="text-base leading-snug">{lives > 0 ? '❤️'.repeat(lives) : 'Plus de vie'}</p>
            : null
        ) : (
          <p className="text-sm leading-snug text-cream/80">{h.game ? <>{when} : <b>{h.game}</b></> : h.keep === 'double' ? 'Plus aucun jeu à venir' : 'Plus aucun duel à venir'}</p>
        )}
      </div>
      {h.now ? <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-black ${malus ? 'bg-red-300 text-velvet' : 'bg-gold-light text-velvet'}`}>EN COURS</span> : null}
    </li>
  )
}
