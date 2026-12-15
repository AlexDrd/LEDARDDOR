'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { QrJoin } from './QrJoin'

const noSubscribe = () => () => {}

/**
 * Accueil pendant le salon : le code de la soirée et le QR code qui mène au choix du pseudo.
 * Sur un écran étroit (téléphone), pas de QR (on ne scanne pas son propre écran) : un bouton « Rejoindre ».
 */
export function LobbyJoin({ code }: { code: string }) {
  // Origine lue côté navigateur seulement (rien au rendu serveur : pas d'écart d'hydratation).
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => null)
  const path = `/jouer/${encodeURIComponent(code)}`
  return (
    <section aria-label="Soirée en cours" className="flex w-full max-w-[24em] flex-col items-center gap-[0.6em]">
      <p className="text-[0.75em] tracking-[0.3em] text-gold-light">SOIRÉE EN COURS</p>
      <p className="gold-text font-display text-[2.6em] font-black leading-none tracking-[0.2em]">{code}</p>
      <div className="hidden w-[min(13em,32vh)] md:block">
        {origin ? <QrJoin url={`${origin}${path}`} size={480} fluid /> : <div className="aspect-square w-full" />}
      </div>
      <p className="hidden font-elegant text-[1em] italic text-cream/80 md:block">Scannez pour choisir votre pseudo</p>
      <Link
        href={path}
        className="gold-button w-full rounded-full px-[1.5em] py-[0.75em] text-[1em] font-bold uppercase tracking-[0.15em] active:brightness-90 md:hidden"
      >
        Rejoindre la soirée
      </Link>
    </section>
  )
}
