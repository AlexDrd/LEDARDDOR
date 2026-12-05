'use client'

import { TEAM_COLORS } from '@/lib/team-colors'

/** Choix d'une couleur d'équipe ; les couleurs prises par les autres équipes sont grisées. */
export function ColorSwatches({ value, taken = [], onChange, size = 'md', disabled }: {
  value: string
  taken?: string[]
  onChange: (hex: string) => void
  size?: 'md' | 'lg'
  disabled?: boolean
}) {
  const dim = size === 'lg' ? 'h-12 w-12' : 'h-10 w-10'
  const used = new Set(taken.map((t) => t.toLowerCase()))
  return (
    <div role="radiogroup" aria-label="Couleur de l'équipe" className="flex flex-wrap gap-2">
      {TEAM_COLORS.map((c) => {
        const selected = c.hex.toLowerCase() === value.toLowerCase()
        const unavailable = !selected && used.has(c.hex.toLowerCase())
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            title={c.name}
            disabled={disabled || unavailable}
            onClick={() => onChange(c.hex)}
            className={`${dim} shrink-0 rounded-full transition-transform disabled:opacity-25 ${selected ? 'scale-110 ring-4 ring-gold-light ring-offset-2 ring-offset-velvet' : 'ring-2 ring-gold/60'}`}
            style={{ backgroundColor: c.hex }}
          />
        )
      })}
    </div>
  )
}
