'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { unlockAudio } from '@/client/audio'
import { fitTvViewport, keepAwake } from '@/client/presentation'
import { shouldSwitch } from '@/client/cast'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { TrophyScene } from '@/components/TrophyScene'
import { GoldDust } from '../ecran/[code]/GoldDust'
import { Screen } from '../ecran/[code]/screen'
import { InstallTvApp } from './install-tv-app'

const POLL_MS = 5000
const shell = 'flex h-dvh w-full flex-col items-center justify-center gap-6 overflow-hidden px-[4.5%] py-6 text-center text-cream'

/**
 * Télé sans Chromecast (navigateur d'une télé Samsung, LG…) : on ouvre /tv une fois, on valide avec OK,
 * puis la page affiche d'elle-même la soirée ouverte la plus récente et bascule sur chaque nouvelle soirée.
 */
export function TvFollower() {
  const [armed, setArmed] = useState(false)
  // Soirée confiée à l'écran (il suit seul la partie suivante, notée dans `shown`).
  const [base, setBase] = useState<string | null>(null)
  const shown = useRef<string | null>(null)
  const follow = useCallback((code: string) => { shown.current = code }, [])
  // Téléphone (appli « Écran télé ») : écrans d'attente réduits comme l'écran de jeu.
  useEffect(() => fitTvViewport(), [])
  // Télé préparée : l'écran ne s'éteint pas pendant l'attente de la soirée.
  useEffect(() => (armed ? keepAwake() : undefined), [armed])

  useEffect(() => {
    if (!armed) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    async function poll() {
      try {
        const res = await fetch('/api/tv', { cache: 'no-store' })
        if (res.ok) {
          const { code } = (await res.json()) as { code: string | null }
          if (alive && shouldSwitch(code, shown.current)) {
            shown.current = code
            setBase(code)
          }
        }
      } catch {
        // Réseau coupé : on réessaie au prochain tour.
      }
      if (alive) timer = setTimeout(poll, POLL_MS)
    }
    void poll()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [armed])

  if (!armed) {
    return (
      <>
      <button
        type="button"
        autoFocus
        onClick={() => { unlockAudio(); setArmed(true) }}
        className="w-full cursor-pointer focus:outline-none"
      >
        <Stage as="div" className={shell}>
          <GoldDust />
          <TrophyScene sparkles={false} className="relative h-[40vh] w-[52vh]" />
          <div className="relative"><Brand size="tv" tagline="« Le quiz le plus prestigieux de la soirée »" /></div>
          <p className="relative mt-4 text-3xl tracking-[0.3em] text-gold-light">APPUYEZ SUR OK POUR PRÉPARER LA TÉLÉ</p>
        </Stage>
      </button>
      {/* Hors du grand bouton : toucher « Installer » ne prépare pas la télé. */}
      <InstallTvApp />
      </>
    )
  }
  if (!base) {
    return (
      <Stage as="div" className={shell}>
        <GoldDust />
        <TrophyScene sparkles={false} className="relative h-[40vh] w-[52vh]" />
        <div className="relative"><Brand size="tv" tagline="« Le quiz le plus prestigieux de la soirée »" /></div>
        <p className="relative mt-4 text-3xl tracking-[0.3em] text-gold-light">LA TÉLÉ EST PRÊTE</p>
        <p className="relative font-elegant text-4xl italic text-cream/80">La soirée s&apos;affichera ici dès qu&apos;elle sera créée.</p>
      </Stage>
    )
  }
  return <Screen key={base} code={base} autoLaunch onCodeChange={follow} />
}
