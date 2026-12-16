'use client'

import { useId, useState } from 'react'
import { field } from '@/components/AtelierShell'
import { normalizeAnswer } from '@/lib/matching'

const MAX = 10

/**
 * « Aussi accepté » : autres façons de nommer la personne (Maïté, Marie-Thérèse Ordonez), en étiquettes.
 * Entrée ou virgule ajoute ; × retire. Les doublons (accents et majuscules ignorés) ne sont pas ajoutés.
 */
export function AliasField({ label, aliases, onChange }: { label: string; aliases: string[]; onChange: (next: string[]) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  const [hint, setHint] = useState<string | null>(null)

  function add(raw: string) {
    const parts = raw.split(',').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)
    if (parts.length === 0) return
    const next = [...aliases]
    for (const part of parts) {
      if (next.length >= MAX) { setHint(`${MAX} variantes au plus.`); break }
      if (next.some((x) => normalizeAnswer(x) === normalizeAnswer(part))) continue
      next.push(part.slice(0, 80))
    }
    onChange(next)
    setText('')
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-alias`} className="text-sm">
        Aussi accepté <span className="text-cream/60">(surnom, nom de scène, nom complet…)</span>
      </label>
      {aliases.length > 0 ? (
        <ul aria-label={`Variantes acceptées pour ${label}`} className="flex flex-wrap gap-2">
          {aliases.map((a) => (
            <li key={a} className="flex items-center gap-1 rounded-full bg-gold/20 py-1 pl-3 pr-1 text-sm ring-1 ring-gold/40">
              {a}
              <button type="button" aria-label={`Retirer ${a}`} onClick={() => { setHint(null); onChange(aliases.filter((x) => x !== a)) }}
                className="grid size-6 place-items-center rounded-full hover:bg-white/20">×</button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id={`${id}-alias`}
          value={text}
          placeholder="Ex. Maïté"
          onChange={(e) => {
            setHint(null)
            if (e.target.value.includes(',')) add(e.target.value)
            else setText(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); add(text) }
          }}
          className={`${field} min-w-0 flex-1`}
        />
        <button type="button" onClick={() => add(text)} disabled={!text.trim()} className="rounded-xl bg-white/15 px-3 text-sm disabled:opacity-40">Ajouter</button>
      </div>
      {hint ? <p role="status" className="text-sm text-cream/70">{hint}</p> : null}
    </div>
  )
}
