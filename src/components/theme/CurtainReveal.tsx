'use client'

import { useCallback, useEffect, useState } from 'react'

const SEEN_KEY = 'ldo_rideau_vu'
const OPEN_KEYS = new Set([' ', 'Enter', 'ArrowRight', 'PageDown'])

/**
 * Grand rideau de l'accueil.
 * Première fois dans l'onglet (ou avec ?rideau) : il reste fermé jusqu'au clic ou à Espace / Entrée / → —
 * l'animateur fait patienter la salle puis lève le rideau. Ensuite il s'ouvre tout seul.
 */
export function CurtainReveal() {
  const [state, setState] = useState<'closed' | 'opening' | 'gone'>('closed')

  const open = useCallback(() => {
    setState((s) => (s === 'closed' ? 'opening' : s))
    try {
      sessionStorage.setItem(SEEN_KEY, '1')
    } catch {
      // navigation privée stricte : tant pis, le reveal reviendra
    }
  }, [])

  useEffect(() => {
    let seen = false
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === '1'
    } catch {}
    const forced = new URLSearchParams(window.location.search).has('rideau')
    if (seen && !forced) {
      // Déjà vu dans cet onglet : il s'ouvre tout seul (à la frame suivante, pour que l'animation parte du rideau fermé).
      const raf = requestAnimationFrame(open)
      return () => cancelAnimationFrame(raf)
    }
    const onKey = (e: KeyboardEvent) => {
      if (!OPEN_KEYS.has(e.key)) return
      e.preventDefault()
      open()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (state !== 'opening') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = window.setTimeout(() => setState('gone'), reduced ? 0 : 1900)
    return () => window.clearTimeout(t)
  }, [state])

  if (state === 'gone') return null
  const opening = state === 'opening'

  return (
    <div
      role={opening ? undefined : 'button'}
      tabIndex={opening ? -1 : 0}
      aria-label="Lever le rideau"
      onClick={open}
      className={`fixed inset-0 z-50 flex overflow-hidden ${opening ? 'pointer-events-none' : 'cursor-pointer'}`}
    >
      <div className={`velvet-drape relative h-full w-1/2 ${opening ? 'curtain-open-left' : ''}`}>
        <div className="absolute inset-y-0 right-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
      </div>
      <div className={`velvet-drape relative h-full w-1/2 ${opening ? 'curtain-open-right' : ''}`}>
        <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
      </div>
      {/* Lambrequin et annonce, par-dessus le rideau fermé */}
      <div aria-hidden className="valance pointer-events-none absolute inset-x-0 top-0 h-[2.5em] md:h-[3em]" />
      <div
        className={`pointer-events-none absolute inset-0 flex items-center justify-center px-[6%] text-center transition-opacity duration-500 ${opening ? 'opacity-0' : 'opacity-100'}`}
      >
        <div className="flex flex-col items-center gap-[1.2em] rounded-full bg-[radial-gradient(closest-side,rgba(43,7,16,0.92),rgba(43,7,16,0.75)_60%,transparent)] px-[4em] py-[3em]">
          <p className="text-[0.85em] tracking-[0.4em] text-gold-light">CÉRÉMONIE DU DARD D&apos;OR</p>
          <p className="gold-text font-display text-[length:min(3.6em,10vw)] font-black leading-tight">
            Le spectacle
            <br />
            va commencer…
          </p>
          <div className="gold-rule w-[min(20em,60vw)]" />
          <p className="twinkle font-elegant text-[1.1em] italic text-cream/80">Cliquez pour lever le rideau</p>
        </div>
      </div>
    </div>
  )
}
