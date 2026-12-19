'use client'

import { useEffect, useState } from 'react'
import { CLASSIC, avatarSrc, offeredAvatars } from '@/lib/avatars'

/** Emojis proposés ; les classiques en attendant la liste, ou si elle ne vient pas. */
export function useOffered(): string[] {
  const [offered, setOffered] = useState(() => offeredAvatars([]))
  useEffect(() => {
    let alive = true
    fetch('/api/avatars', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`emojis ${r.status}`))))
      .then((list: string[]) => { if (alive) setOffered(list) })
      .catch((e: unknown) => console.warn('Emojis indisponibles', e))
    return () => { alive = false }
  }, [])
  return offered
}

/** Un emoji sous forme d'image, prêt à être rangé ailleurs (un emoji classique est dessiné). Navigateur uniquement. */
export async function avatarFile(id: string): Promise<File> {
  const src = avatarSrc(id)
  if (src) {
    const res = await fetch(src)
    if (!res.ok) throw new Error('Emoji introuvable, réessaie.')
    const blob = await res.blob()
    return new File([blob], id, { type: blob.type })
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.font = '200px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(CLASSIC[id], 128, 140)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('Conversion impossible')
  return new File([blob], `${id}.png`, { type: 'image/png' })
}
