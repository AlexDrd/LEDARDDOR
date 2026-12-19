'use client'

import { useState, type ReactNode } from 'react'
import { avatarGroup, groupAvatars, type AvatarGroupId } from '@/lib/avatar-groups'

/** Emojis par catégorie : une seule affichée à la fois (moins d'images à charger, moins à faire défiler). */
export function AvatarTabs({ offered, value, children }: { offered: string[]; value?: string | null; children: (avatars: string[]) => ReactNode }) {
  const groups = groupAvatars(offered)
  // Tant que rien n'est touché : la catégorie de l'emoji déjà choisi (celui de la dernière soirée), sinon la première.
  const [tab, setTab] = useState<AvatarGroupId | null>(null)
  const wanted = tab ?? (value ? avatarGroup(value) : null)
  const open = groups.find((g) => g.id === wanted) ?? groups[0]
  if (!open) return null
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Catégories d’emojis" className="grid grid-cols-4 gap-1.5">
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={g === open}
            onClick={() => setTab(g.id)}
            className={`flex min-h-14 min-w-0 touch-manipulation flex-col items-center justify-center rounded-xl border px-1 py-1 text-xs font-bold ${g === open ? 'border-gold-light bg-gold text-velvet' : 'border-gold/40 bg-black/25 text-cream/85'}`}
          >
            <span aria-hidden className="text-xl leading-tight">{g.icon}</span>{g.label}
          </button>
        ))}
      </div>
      {children(open.avatars)}
    </div>
  )
}
