'use client'

import { useState } from 'react'

/**
 * « ⇅ Inverser le sens » (Classement, Comparaison) : `onInvert` retourne le sens, la consigne et ce qui en dépend ;
 * il renvoie faux si la consigne n'a pas pu être réécrite (l'organisateur est alors prévenu).
 */
export function InvertDirection({ onInvert, hint }: { onInvert: () => boolean; hint: string }) {
  const [warn, setWarn] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      <button type="button" onClick={() => setWarn(!onInvert())} className="w-fit rounded-xl bg-white/15 px-3 py-2 text-sm font-bold active:bg-white/25">
        ⇅ Inverser le sens
      </button>
      <p className="text-sm text-cream/70">{hint}</p>
      {warn ? <p role="status" className="text-sm text-amber-200">Sens inversé, mais la consigne n&apos;a pas pu être réécrite : pense à la modifier.</p> : null}
    </div>
  )
}
