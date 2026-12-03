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

  return (
    <div className="flex w-full flex-col items-center gap-8">
      {winner ? (
        <p
          key="banner"
          className="tv-fade-in rounded-3xl px-12 py-4 text-6xl font-bold text-white"
          style={{ backgroundColor: winner.color }}
        >
          {winner.name} a trouvé !
        </p>
      ) : null}
      <div className="flex items-start justify-center gap-10">
        {swapImages.map((p, i) => (
          <Photo key={p} path={p} alt={`Photo échangée ${i + 1}`} className={solo ? 'h-[52vh] w-[52vh]' : 'h-[44vh] w-[44vh]'} />
        ))}
      </div>
      {swappedNames.length > 0 ? (
        <div key="swapped" className="tv-fade-in flex flex-wrap justify-center gap-x-16 gap-y-2">
          {swappedNames.map((n) => (
            <p key={n} className="text-6xl font-bold text-white">{n}</p>
          ))}
        </div>
      ) : null}
      {originalImages.length > 0 ? (
        <div key="originals" className="tv-fade-in flex items-start justify-center gap-16">
          {originalImages.map((p, i) => (
            <figure key={p} className="flex flex-col items-center gap-3">
              <Photo path={p} alt={realNames[i] ?? `Photo originale ${i + 1}`} className="h-[30vh] w-[30vh]" />
              <figcaption className="text-5xl font-bold text-[#B8864B]">{realNames[i]}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </div>
  )
}
