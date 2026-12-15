'use client'

import { useState } from 'react'

/**
 * « Inviter » : envoie le lien joueur de la soirée (WhatsApp, SMS…) par le menu de partage du téléphone ;
 * sans menu de partage (ordinateur), le lien est copié. Pour un invité qui n'est pas devant la télé.
 */
export function InviteButton({ code }: { code: string }) {
  const [status, setStatus] = useState<string | null>(null)

  async function invite() {
    const url = `${window.location.origin}/jouer/${encodeURIComponent(code)}`
    const text = `Rejoins ma soirée Le Dard d’Or : code ${code}`
    setStatus(null)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Le Dard d’Or', text, url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // partage annulé
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setStatus(`Lien copié : ${url}`)
    } catch {
      setStatus(`À envoyer : ${url}`)
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => void invite()}
        className="w-full max-w-xs rounded-full bg-gold px-5 py-3 text-lg font-bold text-velvet active:bg-gold-light"
      >
        📤 Inviter un joueur
      </button>
      {status ? <p role="status" className="break-all text-sm text-cream/80">{status}</p> : null}
    </div>
  )
}
