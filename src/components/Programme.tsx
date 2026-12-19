'use client'

import { useEffect } from 'react'
import type { ProgrammeView } from '@/engine/snapshot'
import { avatarSrc } from '@/lib/avatars'
import { FACES, ProgrammeFx, ProgrammeTitle } from './ProgrammeFx'

/** « Au programme » : un jeu de plus à chaque « Suivant », le dernier arrivé en pleine lumière avec sa petite mise en scène. */
export function Programme({ programme }: { programme: ProgrammeView }) {
  const { total, shown } = programme
  const cols = total <= 4 ? 2 : total <= 9 ? 3 : 4
  const start = shown.length === 0
  // Têtes du duel de visages chargées d'avance.
  useEffect(() => { for (const id of FACES) new Image().src = avatarSrc(id) ?? '' }, [])
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-[4vh]">
      <div className="flex flex-col items-center gap-[2vh]">
        <h1 className={`gold-text text-center font-display font-black leading-tight transition-[font-size] duration-700 ${start ? 'text-[9vw]' : 'text-[3.6vw]'}`}>Au programme</h1>
        <div className={`gold-rule transition-[width] duration-700 ${start ? 'w-[60vw]' : 'w-[30vw]'}`} />
      </div>
      {start ? null : (
        // Places réservées d'avance : les jeux déjà présentés ne bougent plus quand un autre arrive.
        <ol className="grid w-[86vw] gap-[1.6vw]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: total }, (_, i) => {
            const game = shown[i]
            if (!game) return <li key={i} aria-hidden className="h-[21vh]" />
            const now = i === shown.length - 1
            return (
              <li key={i} aria-label={game.title} className={`relative h-[21vh] text-center font-display font-black leading-[1.1] transition-[scale] duration-500 ${cols === 4 ? 'text-[2vw]' : 'text-[2.8vw]'} ${game.id === 'roue' ? 'pg-roue' : 'programme-in'} ${now ? 'z-10 scale-[1.05] text-gold-light' : 'text-cream/85'}`}>
                <div aria-hidden className={`absolute inset-0 rounded-[1.4vw] border-[0.35vh] transition-all duration-500 ${now ? 'border-gold-light bg-gold/25 shadow-[0_0_5vh_rgba(241,201,91,0.45)]' : 'border-gold/30 bg-black/30'} ${now && game.id === 'swap-face' ? 'pg-swap-case' : ''}`} />
                {now ? <ProgrammeFx id={game.id} title={game.title} /> : <ProgrammeTitle title={game.title} />}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
