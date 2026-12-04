import { mediaUrl } from '@/client/media'
import type { ScreenViewProps } from '../types'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const flag = str(view.data.flagImage)
  const country = str(view.data.country)
  const anecdote = str(view.data.anecdote)
  const winner = round?.winner ? teams.find((t) => t.id === round.winner?.teamId) : undefined
  // Budget de hauteur (h = hauteur de la fenêtre) : marges 48 + bandeau 76 + écarts 16 entre blocs
  // + drapeau + pays (text-7xl, 2 lignes max, 180) + anecdote (text-5xl, 3 lignes max, 198).
  // Étape 2 avec anecdote, drapeau 22vh : 720 px -> 158 (total 708) ; 1080 px -> 238 (total 788).
  // Étape 1, drapeau 45vh : 720 px -> 324 (total 660). Étape 0, drapeau 60vh. Tout tient sans défilement.
  const height = anecdote ? 'h-[22vh]' : country ? 'h-[45vh]' : 'h-[60vh]'

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-hidden">
      {winner ? (
        <p
          key="banner"
          className="tv-fade-in shrink-0 rounded-3xl px-12 py-2 text-5xl font-bold leading-tight text-white"
          style={{ backgroundColor: winner.color }}
        >
          {winner.name} a trouvé !
        </p>
      ) : null}
      {flag ? (
        <div className={`${height} max-w-[80%] shrink-0 rounded-3xl border-4 border-[#B8864B] bg-white p-4`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={flag} src={mediaUrl(flag)} alt={country ? `Drapeau : ${country}` : 'Drapeau à deviner'} className="h-full w-auto max-w-full object-contain" />
        </div>
      ) : null}
      {country ? (
        <p key="country" className="tv-fade-in max-w-[90%] shrink-0 text-center text-7xl font-bold leading-tight text-[#B8864B]">{country}</p>
      ) : null}
      {anecdote ? (
        <p key="anecdote" className="tv-fade-in line-clamp-3 max-w-[85%] shrink-0 text-center text-5xl leading-snug text-white">{anecdote}</p>
      ) : null}
    </div>
  )
}
