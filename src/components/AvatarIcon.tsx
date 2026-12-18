'use client'

import { useState } from 'react'
import { CLASSIC, avatarLabel, avatarSrc, isAvatar } from '@/lib/avatars'

/** Emoji d'un joueur, dans un carré de côté `size` (ex. « 9vh ») ; un GIF reste animé. Sans emoji connu : rien. */
export function AvatarIcon({ id, size, className = '' }: { id?: string | null; size: string; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  if (!isAvatar(id)) return null
  const src = avatarSrc(id)
  return (
    <span role="img" aria-label={avatarLabel(id)} className={`inline-flex shrink-0 items-center justify-center align-middle not-italic leading-none ${className}`} style={{ width: size, height: size, fontSize: `calc(${size} * 0.8)` }}>
      {src && broken !== src ? (
        // Image retirée ou réseau coupé : un singe plutôt qu'un carré cassé.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(src)} className="h-full w-full object-contain" />
      ) : (CLASSIC[id] ?? '🐵')}
    </span>
  )
}

/** À l'annonce d'une bonne réponse sur la télé : l'emoji du joueur qui a trouvé surgit. */
export function FinderIcon({ player, size }: { player?: { avatar?: string }; size: string }) {
  return player?.avatar ? <AvatarIcon id={player.avatar} size={size} className="finder-pop drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]" /> : null
}
