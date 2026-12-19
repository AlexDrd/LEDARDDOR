'use client'

import { AvatarIcon } from '@/components/AvatarIcon'
import { AvatarTabs } from '@/components/AvatarTabs'
import { avatarLabel, isFree } from '@/lib/avatars'

/** Choix de l'emoji en arrivant, par catégorie ; ceux des autres invités sont grisés. */
export function AvatarPicker({ value, offered, taken, onPick }: { value: string | null; offered: string[]; taken: string[]; onPick: (id: string) => void }) {
  return (
    <AvatarTabs offered={offered} value={value}>{(avatars) => (
    <div role="radiogroup" aria-label="Ton emoji" className="grid grid-cols-5 gap-2">
      {avatars.map((id) => {
        const gone = !isFree(id, taken, offered)
        const on = value === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={gone ? `${avatarLabel(id)} (déjà pris)` : avatarLabel(id)}
            disabled={gone}
            onClick={() => onPick(id)}
            className={`flex aspect-square touch-manipulation items-center justify-center rounded-xl border-2 transition-transform ${on ? 'scale-105 border-gold-light bg-gold/30 shadow-[0_0_14px_rgba(241,201,91,0.6)]' : 'border-transparent bg-black/25'} ${gone ? 'opacity-20 grayscale' : ''}`}
          >
            <AvatarIcon id={id} size="min(3.2rem,13vw)" />
          </button>
        )
      })}
    </div>
    )}</AvatarTabs>
  )
}
