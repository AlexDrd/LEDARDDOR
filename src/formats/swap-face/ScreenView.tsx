import type { TeamView } from '@/engine/snapshot'
import type { PublicSnapshot } from '@/engine/snapshot'
import type { PublicItemView } from '../types'
import { mediaUrl } from '@/client/media'

type Round = NonNullable<PublicSnapshot['current']>['round']

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function Photo({ path, alt, className }: { path: string; alt: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(path)} alt={alt} className={`${className} rounded-3xl border-4 border-[#B8864B] object-cover`} />
}

export function ScreenView({ view, round, teams }: { view: PublicItemView; round: Round; teams: TeamView[] }) {
  const swapImages = strings(view.data.swapImages)
  const swappedNames = strings(view.data.swappedNames)
  const originalImages = strings(view.data.originalImages)
  const realNames = strings(view.data.realNames)
  const winner = round?.winner ? teams.find((t) => t.id === round.winner?.teamId) : undefined
  const solo = swapImages.length === 1

  // Budget de hauteur (h = hauteur de la fenêtre) : marges 48 + bandeau 64 + écart 16 + image + écart 16 + noms (2 lignes max, 104).
  // Image seule 66vh : 1080 px -> 713 (total 961) ; 864 px -> 570 (total 818). Tout tient sans défilement.
  // Révélation : images échangées à gauche, originales (30vh) à droite, côte à côte.
  const size = solo ? 'h-[66vh] w-[66vh]' : 'h-[44vh] w-[44vh]'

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
      <div className="flex min-h-0 items-center justify-center gap-12">
        <div className="flex min-h-0 flex-col items-center gap-4">
          <div className="flex items-start justify-center gap-8">
            {swapImages.map((p, i) => (
              <Photo key={p} path={p} alt={`Photo échangée ${i + 1}`} className={`${size} shrink-0`} />
            ))}
          </div>
          {swappedNames.length > 0 ? (
            <div key="swapped" className="tv-fade-in flex flex-wrap justify-center gap-x-12 gap-y-2">
              {swappedNames.map((n, i) => (
                <p key={i} className="text-5xl font-bold leading-none text-white">{n}</p>
              ))}
            </div>
          ) : null}
        </div>
        {originalImages.length > 0 ? (
          <div key="originals" className="tv-fade-in flex items-start justify-center gap-8">
            {originalImages.map((p, i) => (
              <figure key={p} className="flex flex-col items-center gap-3">
                <Photo path={p} alt={realNames[i] ?? `Photo originale ${i + 1}`} className="h-[30vh] w-[30vh]" />
                <figcaption className="text-center text-5xl font-bold leading-none text-[#B8864B]">{realNames[i]}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
