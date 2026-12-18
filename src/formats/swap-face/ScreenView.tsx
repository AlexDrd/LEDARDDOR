import type { TeamView } from '@/engine/snapshot'
import type { PublicSnapshot } from '@/engine/snapshot'
import type { PublicItemView } from '../types'
import { Fragment, useState, type CSSProperties } from 'react'
import { FinderIcon } from '@/components/AvatarIcon'
import { mediaUrl } from '@/client/media'

type Round = NonNullable<PublicSnapshot['current']>['round']

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/**
 * Photo entière, jamais recadrée (un gros plan serré perdait le menton et le haut du crâne) :
 * l'image tient dans le cadre, le vide autour est comblé par la même photo, floutée.
 */
function Photo({ path, alt, className, onReady }: { path: string; alt: string; className: string; onReady?: () => void }) {
  const src = mediaUrl(path)
  return (
    <span className={`${className} relative block overflow-hidden rounded-3xl border-4 border-gold bg-black`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        // Photo déjà en cache : `onLoad` peut être passé avant l'écoute.
        ref={(el) => { if (el?.complete) onReady?.() }}
        onLoad={onReady}
        onError={onReady}
        className="absolute inset-0 h-full w-full object-contain"
      />
    </span>
  )
}

/**
 * Vraie photo à la révélation : elle jaillit de derrière la photo échangée en tournoyant, puis son nom apparaît.
 * L'animation attend que l'image soit chargée (sinon un cadre vide tournerait).
 */
function Original({ path, name, alt, side, order }: { path: string; name?: string; alt: string; side: 'left' | 'right'; order: number }) {
  const [ready, setReady] = useState(false)
  const dir = side === 'left' ? 1 : -1
  const spin = { '--swap-from': `${dir * 32}vw`, '--swap-turn': `${dir * 1080}deg`, animationDelay: `${order * 0.35}s` } as CSSProperties
  return (
    <figure className="flex min-w-0 flex-col items-center gap-3">
      <div className={`max-w-full ${ready ? 'swap-spin-in' : 'opacity-0'}`} style={spin}>
        <Photo path={path} alt={alt} onReady={() => setReady(true)} className="h-[30vh] w-[30vh] max-w-full" />
      </div>
      <figcaption
        className={`${ready ? 'swap-name-in' : 'opacity-0'} line-clamp-2 min-h-[2.5em] text-center font-elegant text-5xl font-bold italic leading-tight text-gold-light`}
        style={{ animationDelay: `${1.3 + order * 0.35}s` }}
      >
        {name}
      </figcaption>
    </figure>
  )
}

export function ScreenView({ view, round, teams }: { view: PublicItemView; round: Round; teams: TeamView[] }) {
  const swapImages = strings(view.data.swapImages)
  const swappedNames = strings(view.data.swappedNames)
  const originalImages = strings(view.data.originalImages)
  const realNames = strings(view.data.realNames)
  const winner = round?.winner ? teams.find((t) => t.id === round.winner?.teamId) : undefined
  const solo = swapImages.length === 1

  // Mise en page fixe d'une étape à l'autre : la photo échangée ne bouge jamais.
  // Rangée du haut : titre, remplacé par le bandeau du gagnant. Centre : la ou les photos échangées.
  // Côtés : les photos originales à la révélation (la 1re à gauche, la 2e à droite). Dessous : zone des noms, réservée.
  // Hauteur (1080 px) : marges 48 + titre 10vh (108) + écarts 32 + photo 64vh (691) + noms 12vh (130) = 1009 px.
  const size = solo ? 'h-[64vh] w-[64vh]' : 'h-[44vh] w-[44vh]'
  const sides = [originalImages.filter((_, i) => i % 2 === 0), originalImages.filter((_, i) => i % 2 === 1)]

  const original = (p: string) => {
    const i = originalImages.indexOf(p)
    return <Original key={p} path={p} name={realNames[i]} alt={realNames[i] ?? `Photo originale ${i + 1}`} side={i % 2 === 0 ? 'left' : 'right'} order={i} />
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-hidden px-8 py-6">
      <div className="flex h-[10vh] shrink-0 items-center justify-center">
        {winner ? (
          <p
            key="banner"
            className="tv-fade-in flex items-center gap-6 rounded-3xl px-10 py-1 text-5xl font-bold leading-tight text-cream"
            style={{ backgroundColor: winner.color }}
          >
            <FinderIcon player={round?.winner?.player} size="8.5vh" />
            <span>{winner.name} a trouvé !</span>
          </p>
        ) : (
          <h2 className="gold-text font-display text-6xl font-black leading-tight">Swap Face</h2>
        )}
      </div>
      <div className="grid w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-8">
        <div className="flex min-w-0 flex-col items-center gap-6">{sides[0].map(original)}</div>
        <div className="relative z-10 flex items-start justify-center gap-8">
          {swapImages.map((p, i) => (
            <Photo key={p} path={p} alt={`Photo échangée ${i + 1}`} className={`${size} shrink-0`} />
          ))}
        </div>
        <div className="flex min-w-0 flex-col items-center gap-6">{sides[1].map(original)}</div>
      </div>
      <div className="flex h-[12vh] w-full shrink-0 items-start justify-center">
        {swappedNames.length > 0 ? (
          // Les deux noms acceptés, séparés par « ou » : l'un ou l'autre est la bonne réponse.
          <div key="swapped" className="tv-fade-in flex flex-wrap items-baseline justify-center gap-x-8 gap-y-2">
            {swappedNames.map((n, i) => (
              <Fragment key={i}>
                {i > 0 ? <span className="font-elegant text-4xl italic text-gold-light">ou</span> : null}
                <p className="font-elegant text-5xl font-bold italic leading-none text-cream">{n}</p>
              </Fragment>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
