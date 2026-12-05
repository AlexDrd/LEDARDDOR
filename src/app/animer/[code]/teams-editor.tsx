'use client'

import { useState } from 'react'
import type { HostSnapshot } from '@/engine/snapshot'
import { ColorSwatches } from '@/components/theme/ColorSwatches'
import { colorName, textOn } from '@/lib/team-colors'

type Team = HostSnapshot['teams'][number]
export type TeamPatch = { name?: string; color?: string }

/**
 * Au salon : renommer une équipe ou changer sa couleur (les invités choisissent souvent !).
 * Un appui sur l'équipe ouvre son éditeur ; le nom est enregistré en quittant le champ.
 */
export function TeamsEditor({ teams, busy, onUpdate }: {
  teams: Team[]
  busy: string | null
  onUpdate: (teamId: string, patch: TeamPatch) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/20 p-4" aria-label="Équipes">
      <h2 className="font-display text-lg font-bold tracking-[0.1em] text-gold-light">LES ÉQUIPES</h2>
      <p className="-mt-2 text-sm text-cream/70">Touchez une équipe pour changer son nom ou sa couleur.</p>
      <ul className="flex flex-col gap-2">
        {teams.map((t) => (
          <li key={t.id} className="flex flex-col gap-3">
            <button
              type="button"
              aria-expanded={open === t.id}
              onClick={() => setOpen(open === t.id ? null : t.id)}
              className="flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 text-left ring-2 ring-gold/60"
              style={{ backgroundColor: t.color, color: textOn(t.color) }}
            >
              <span className="min-w-0 truncate font-elegant text-xl font-bold italic">{t.name}</span>
              <span className="shrink-0 text-sm opacity-80">{colorName(t.color) ?? ''} {open === t.id ? '▲' : '✎'}</span>
            </button>
            {open === t.id ? (
              <TeamForm
                key={`${t.id}:${t.name}`}
                team={t}
                taken={teams.filter((o) => o.id !== t.id).map((o) => o.color)}
                busy={busy === `team:${t.id}`}
                onUpdate={(patch) => onUpdate(t.id, patch)}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function TeamForm({ team, taken, busy, onUpdate }: {
  team: Team
  taken: string[]
  busy: boolean
  onUpdate: (patch: TeamPatch) => void
}) {
  const [name, setName] = useState(team.name)
  const save = () => {
    const n = name.trim()
    if (n && n !== team.name) onUpdate({ name: n })
    else setName(team.name)
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-white/5 p-3">
      <label className="flex flex-col gap-1 text-sm text-cream/70">
        Nom
        <input
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          className="rounded-xl border-2 border-gold/60 bg-black/30 px-3 py-2 font-elegant text-xl italic text-cream focus:border-gold-light focus:outline-none"
        />
      </label>
      <ColorSwatches
        value={team.color}
        taken={taken}
        size="lg"
        disabled={busy}
        onChange={(color) => onUpdate({ color })}
      />
    </div>
  )
}
