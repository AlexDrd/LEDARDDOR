'use client'

import { useState, useSyncExternalStore } from 'react'
import { installStore, runningAsApp } from '@/client/install'
import { isPhone } from '@/client/presentation'

const noSubscribe = () => () => {}

/**
 * Page /tv ouverte sur un téléphone (pas encore installée) : bouton « Installer l'appli Écran télé »
 * (l'appli s'ouvre en plein écran, sans barre d'adresse). Sans proposition de Chrome : le chemin par le menu.
 * Tailles : normales à la verticale ; à l'horizontale la page est réduite au tiers, d'où les grandes tailles.
 */
export function InstallTvApp() {
  const app = useSyncExternalStore(noSubscribe, runningAsApp, () => true)
  const phone = useSyncExternalStore(noSubscribe, () => isPhone(screen.width, screen.height, window.matchMedia('(pointer: coarse)').matches), () => false)
  const available = useSyncExternalStore(installStore.subscribe, installStore.available, () => false)
  const [installed, setInstalled] = useState(false)

  // Ordinateur ou télé : rien, même si Chrome y propose l'installation (l'appli ne sert qu'au téléphone).
  if (app || !phone) return null

  async function install() {
    if ((await installStore.prompt()) === 'accepted') setInstalled(true)
  }

  return (
    <div className="fixed inset-x-0 top-0 z-50 flex justify-center p-3 landscape:p-8">
      <div className="flex max-w-full flex-col items-center gap-2 rounded-2xl border-2 border-gold/70 bg-black/85 p-4 text-center text-cream shadow-2xl landscape:gap-4 landscape:rounded-[2rem] landscape:p-10">
        {installed ? (
          <p className="text-base landscape:text-5xl">
            Installée ! Ouvre <span className="font-bold text-gold-light">« Dard d’Or Télé »</span> depuis l’écran d’accueil.
          </p>
        ) : available ? (
          <>
            <button
              type="button"
              onClick={() => void install()}
              className="gold-button rounded-full px-6 py-3 text-lg font-bold landscape:px-16 landscape:py-8 landscape:text-6xl"
            >
              📲 Installer l’appli Écran télé
            </button>
            <p className="text-sm text-cream/75 landscape:text-4xl">Elle s’ouvrira en plein écran, sans barre d’adresse.</p>
          </>
        ) : (
          <p className="text-sm landscape:text-4xl">
            Plein écran : menu <span className="font-bold">⋮</span> de Chrome → « Ajouter à l’écran d’accueil » → <span className="font-bold text-gold-light">Installer</span>
          </p>
        )}
      </div>
    </div>
  )
}
