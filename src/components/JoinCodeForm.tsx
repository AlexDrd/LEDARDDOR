'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

/** Saisie du code de la soirée (4 à 8 caractères) puis direction /jouer/CODE. */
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
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col items-center gap-4">
      <label htmlFor={id} className="text-center text-xs tracking-[0.3em] text-gold-light">
        CODE DE LA SOIRÉE
      </label>
      <div className={`flex w-full gap-3 ${compact ? 'flex-row' : 'flex-col'}`}>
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
          className={`min-w-0 flex-1 rounded-2xl border-2 border-gold/70 bg-black/25 px-4 text-center font-display font-black uppercase tracking-[0.3em] text-gold-light placeholder:text-cream/25 focus:border-gold-light focus:outline-none ${compact ? 'py-3 text-2xl' : 'py-5 text-4xl'}`}
        />
        <button
          type="submit"
          aria-disabled={!ready}
          className={`gold-button shrink-0 rounded-full font-bold uppercase tracking-[0.15em] ${compact ? 'px-6 text-lg' : 'w-full py-4 text-xl'}`}
        >
          Entrer
        </button>
      </div>
    </form>
  )
}
