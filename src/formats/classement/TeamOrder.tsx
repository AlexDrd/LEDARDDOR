import type { PlayerReviewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { isRightAt, parseOrder, type RankedId } from './definition'

interface Item { id: string; name: string; image: string }

/**
 * Pendant la révélation : le classement envoyé par l'équipe, figé, à comparer avec la télé.
 * Un rang dévoilé et bien placé se coche, au même moment que la pastille de l'équipe à l'écran.
 */
export function TeamOrder({ view, myTeamAnswer }: PlayerReviewProps) {
  const data = view.data as { items?: Item[]; revealed?: RankedId[] }
  const byId = new Map((data.items ?? []).map((i) => [i.id, i]))
  const revealed = data.revealed ?? []
  if (myTeamAnswer === null) return <p className="text-center text-lg font-bold">Ton équipe n&apos;a rien envoyé.</p>
  const order = parseOrder(myTeamAnswer)
  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-center text-base font-semibold text-gold">Le classement de ton équipe</p>
      <ol className="flex w-full flex-col gap-1.5">
        {order.map((id, rank) => {
          const item = byId.get(id)
          const right = isRightAt(order, rank, revealed)
          return (
            <li key={id} className={`flex min-w-0 items-center gap-2 rounded-xl border-2 py-1 pl-1 pr-2 transition-colors duration-500 ${right ? 'border-emerald-400 bg-emerald-900/50' : 'border-transparent bg-bordeaux'}`}>
              <span className="w-6 shrink-0 text-center text-lg font-bold text-gold">{rank + 1}</span>
              {item?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(item.image)} alt="" className="h-8 w-8 shrink-0 rounded object-cover object-[50%_15%]" />
              ) : null}
              <span className="min-w-0 flex-1 break-words text-[15px] font-bold leading-tight text-cream">{item?.name ?? '?'}</span>
              {right ? <span role="img" aria-label="bien placé" className="shrink-0 text-xl font-black leading-none text-emerald-300">✓</span> : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
