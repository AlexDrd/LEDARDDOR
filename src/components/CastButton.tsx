'use client'

import { useState, useSyncExternalStore } from 'react'
import { castSupported, castUrl, isCasting, startCast, stopCast, subscribeCast, type CastFailure } from '@/client/cast'

const MESSAGES: Record<CastFailure, string | null> = {
  cancelled: null,
  'no-device': 'Aucune télé compatible trouvée.',
  failed: 'La diffusion n’a pas pu démarrer.',
}

const host = () => window.location.host
const noSubscribe = () => () => {}

/**
 * « Diffuser sur la télé » : avec une Chromecast (ou une télé Google TV), Chrome envoie l'écran de la soirée
 * à la télé et le téléphone reste la télécommande. Sinon, mode d'emploi de la page /tv.
 */
export function CastButton({ code, className = '' }: { code: string; className?: string }) {
  const casting = useSyncExternalStore(subscribeCast, isCasting, () => false)
  const supported = useSyncExternalStore(noSubscribe, castSupported, () => false)
  const site = useSyncExternalStore(noSubscribe, host, () => '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [help, setHelp] = useState(false)

  async function cast() {
    setError(null)
    if (!supported) { setHelp(true); return }
    setBusy(true)
    const failure = await startCast(castUrl(window.location.origin, code))
    setBusy(false)
    if (failure) {
      setError(MESSAGES[failure])
      if (failure === 'no-device') setHelp(true)
    }
  }

  return (
    <div className={`flex w-full flex-col items-center gap-2 ${className}`}>
      {casting ? (
        <div className="flex w-full items-center justify-between gap-3 rounded-full border-2 border-gold/80 bg-gold/10 px-5 py-2">
          <span className="text-base font-bold text-gold-light">📺 Diffusé sur la télé</span>
          <button type="button" onClick={stopCast} className="rounded-full px-3 py-1 text-sm text-cream/80 underline underline-offset-4 active:bg-white/10">
            Arrêter
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void cast()}
          className="gold-button w-full rounded-full px-5 py-3 text-lg font-bold active:brightness-90 disabled:opacity-60"
        >
          {busy ? 'Recherche de la télé…' : '📺 Diffuser sur la télé'}
        </button>
      )}
      {error ? <p role="status" className="text-center text-sm text-gold">{error}</p> : null}
      {help ? (
        <div className="w-full rounded-2xl border border-gold/30 bg-black/25 p-3 text-left text-sm text-cream/85">
          <p className="font-bold text-gold-light">Télé sans Chromecast</p>
          <p className="mt-1">
            Sur la télé, ouvrez le navigateur à l&apos;adresse <span className="font-bold text-cream">{site}/tv</span> et validez avec OK.
            Elle affichera la soirée toute seule (mettez-la en favori pour les prochaines fois).
          </p>
          {!supported ? <p className="mt-1 text-cream/60">La diffusion directe demande Chrome (Android ou ordinateur).</p> : null}
        </div>
      ) : (
        <button type="button" onClick={() => setHelp(true)} className="text-xs text-cream/60 underline underline-offset-4">
          Télé sans Chromecast ?
        </button>
      )}
    </div>
  )
}
