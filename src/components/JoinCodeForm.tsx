'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

/**
 * Saisie du code de la soirée (4 à 8 caractères) puis direction /jouer/CODE.
 * Tailles en em : le formulaire grandit avec la taille de texte du parent (accueil sur grand écran).
 */
export function JoinCodeForm({ compact = false, autoFocus = false }: { compact?: boolean; autoFocus?: boolean }) {
  const router = useRouter()
  const id = useId()
  const [code, setCode] = useState('')
  const ready = code.trim().length >= 4

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length >= 4) router.push(`/jouer/${encodeURIComponent(c)}`)
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-[24em] flex-col items-center gap-[1em]">
      <label htmlFor={id} className="text-center text-[0.75em] tracking-[0.3em] text-gold-light">
        CODE DE LA SOIRÉE
      </label>
      <div className={`flex w-full gap-[0.75em] ${compact ? 'flex-row' : 'flex-col'}`}>
        <input
          id={id}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={8}
          placeholder="ABCD"
          className={`min-w-0 flex-1 border-2 border-gold/70 bg-black/25 text-center font-display font-black uppercase tracking-[0.3em] text-gold-light placeholder:text-cream/25 focus:border-gold-light focus:outline-none ${compact ? 'rounded-[0.67em] px-[0.67em] py-[0.5em] text-[1.5em]' : 'rounded-[0.45em] px-[0.45em] py-[0.55em] text-[2.25em]'}`}
        />
        <button
          type="submit"
          aria-disabled={!ready}
          className={`gold-button shrink-0 rounded-full font-bold uppercase tracking-[0.15em] ${compact ? 'px-[1.33em] text-[1.125em]' : 'w-full py-[0.8em] text-[1.25em]'}`}
        >
          Entrer
        </button>
      </div>
    </form>
  )
}
