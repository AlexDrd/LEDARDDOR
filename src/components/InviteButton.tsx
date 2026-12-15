'use client'

import { useState } from 'react'
import { inviteMessage } from '@/client/organizer-menu'

/**
 * Envoie l'invitation de la soirée (lien pour jouer + lien de l'écran) par le menu de partage du téléphone ;
 * sans menu de partage (ordinateur), le texte complet est copié. Renvoie le message d'état à afficher
 * (« Invitation copiée… »), ou null si le partage a eu lieu ou a été annulé.
 */
export async function shareInvite(code: string): Promise<string | null> {
  const m = inviteMessage(window.location.origin, code)
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(m)
      return null
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return null // partage annulé
    }
  }
  const full = `${m.text} ${m.url}`
  try {
    await navigator.clipboard.writeText(full)
    return `Invitation copiée : ${m.url}`
  } catch {
    return `À envoyer : ${m.url}`
  }
}

/** « Inviter un joueur » : pour un invité qui n'est pas devant la télé. */
export function InviteButton({ code, className = '' }: { code: string; className?: string }) {
  const [status, setStatus] = useState<string | null>(null)
  return (
    <div className={`flex w-full flex-col items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => { setStatus(null); void shareInvite(code).then(setStatus) }}
        className="w-full max-w-xs rounded-full bg-gold px-5 py-3 text-lg font-bold text-velvet active:bg-gold-light"
      >
        📤 Inviter un joueur
      </button>
      {status ? <p role="status" className="break-all text-sm text-cream/80">{status}</p> : null}
    </div>
  )
}
