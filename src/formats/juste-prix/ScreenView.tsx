import { TeamName } from '@/components/TeamName'
import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { effectiveWinnerId, euro, lastGuesses, verdictArrow, verdictLabel } from './view-logic'

interface Item { id: string; name: string; description?: string; image: string }

const GOLD = 'text-gold'

function Photo({ item, className }: { item: Item; className: string }) {
  // Image vide (aperçu de l'atelier) : case neutre, jamais d'<img src="">.
  if (!item.image) return <span aria-hidden className={`${className} bg-white/10`} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(item.image)} alt="" className={`${className} object-cover`} />
}

/** Cellule verticale (étapes 0 et révélation) : image, nom, description ou prix. */
function BigCell({ item, price, desc, fade }: { item: Item; price?: number; desc?: boolean; fade?: boolean }) {
  return (
    <div className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl bg-white/10 px-3 py-2 ${fade ? 'tv-fade-in' : ''}`}>
      <Photo item={item} className={`${desc ? 'h-[16vh] w-[16vh]' : 'h-[14vh] w-[14vh]'} shrink-0 rounded-xl`} />
      <p className="w-full truncate text-center text-5xl font-bold leading-tight text-cream">{item.name}</p>
      {desc && item.description ? <p className="line-clamp-1 w-full text-center text-5xl leading-tight text-cream/80">{item.description}</p> : null}
      {price !== undefined ? <p className={`text-5xl font-bold leading-tight tabular-nums ${GOLD}`}>{euro(price)}</p> : null}
    </div>
  )
}

/** Cellule compacte horizontale (manche en cours, résultat final). */
function SmallCell({ item, price }: { item: Item; price?: number }) {
  return (
    <div className="flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl bg-white/10 px-3 py-1">
      <Photo item={item} className="h-[8vh] w-[8vh] shrink-0 rounded-lg" />
      <span className="min-w-0 flex-1 truncate text-5xl font-bold leading-none text-cream">{item.name}</span>
      {price !== undefined ? <span className={`shrink-0 text-5xl font-bold leading-none tabular-nums ${GOLD}`}>{euro(price)}</span> : null}
    </div>
  )
}

function Pill({ team }: { team: TeamView }) {
  return (
    <span className="inline-flex max-w-full items-center rounded-full px-5 text-5xl font-bold leading-tight text-cream" style={{ backgroundColor: team.color }}>
      <span className="truncate">{team.name}</span>
    </span>
  )
}

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as { items?: Item[]; prices?: number[]; total?: number; final?: boolean }
  const items = data.items ?? []
  const prices = data.prices ?? []
  const byId = (id: string | null | undefined) => teams.find((t) => t.id === id)
  const turn = round?.turn
  const winner = byId(effectiveWinnerId(round))
  const history = turn?.history ?? []
  const cols = items.length === 1 ? 1 : items.length <= 4 && items.length !== 3 ? 2 : 3
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(items.length / cols) || 1}, minmax(0, 1fr))` }
  const gridClass = 'grid min-h-0 flex-1 gap-3'
  const wrap = 'flex h-full min-h-0 w-full flex-col gap-4 overflow-hidden px-12 py-6'

  // Étape finale : total en très grand, puis l'équipe gagnante.
  if (data.final) {
    return (
      <div className={wrap}>
        <div className="tv-fade-in flex shrink-0 flex-col items-center gap-2">
          <p className={`text-5xl font-bold leading-tight ${GOLD}`}>Prix total</p>
          <p className="text-9xl font-bold leading-none tabular-nums text-cream">{euro(data.total ?? 0)}</p>
          {winner ? (
            <p className="text-5xl font-bold leading-tight text-cream">L&apos;équipe <TeamName team={winner} /> a trouvé !</p>
          ) : (
            <p className="text-5xl font-bold leading-tight text-cream/80">Personne n&apos;a trouvé</p>
          )}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2">
          {items.map((it, i) => <SmallCell key={it.id} item={it} price={prices[i]} />)}
        </div>
      </div>
    )
  }

  // Étapes de révélation : les prix apparaissent sous chaque objet.
  if (view.step >= 2) {
    return (
      <div className={wrap}>
        <h1 className={`shrink-0 text-center text-5xl font-bold leading-tight ${GOLD}`}>Les prix</h1>
        <div className={gridClass} style={grid}>
          {items.map((it, i) => <BigCell key={it.id} item={it} price={prices[i]} fade={i === prices.length - 1 && prices[i] !== undefined} />)}
        </div>
      </div>
    )
  }

  // Étape 0 : présentation.
  if (view.step === 0 || !turn) {
    return (
      <div className={wrap}>
        <h1 className="shrink-0 text-center text-6xl font-bold leading-tight text-cream">Trouvez le prix total !</h1>
        <div className={gridClass} style={grid}>
          {items.map((it) => <BigCell key={it.id} item={it} desc />)}
        </div>
      </div>
    )
  }

  // Étape 1 : manche tour par tour.
  const closed = round?.status === 'closed'
  const current = byId(turn.teamId)
  const last = history[history.length - 1]
  const recent = lastGuesses(history.slice(0, -1), 3)
  return (
    <div className={wrap}>
      <div className="grid shrink-0 grid-cols-3 gap-2">
        {items.map((it) => <SmallCell key={it.id} item={it} />)}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-8">
        {closed ? (
          winner ? null : <p className="tv-fade-in text-5xl font-bold leading-tight text-cream/80">Manche terminée</p>
        ) : (
          <>
            {current ? <Pill team={current} /> : null}
            <Countdown deadline={turn.deadline} />
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 overflow-hidden text-center">
        {closed && winner && last ? (
          <p className="tv-fade-in text-6xl font-bold leading-tight text-cream">
            L&apos;équipe <TeamName team={winner} /> a trouvé : {euro(last.value)} !
          </p>
        ) : last ? (
          <div key={history.length} className="tv-fade-in flex flex-col items-center gap-1">
            <p className="text-9xl font-bold leading-none tabular-nums text-cream">{euro(last.value)}</p>
            <p className={`text-6xl font-bold leading-tight ${last.verdict === 'exact' ? GOLD : 'text-cream'}`}>
              {verdictLabel(last.verdict)} {verdictArrow(last.verdict)}
            </p>
          </div>
        ) : (
          <p className="text-5xl font-bold leading-tight text-cream/70">Faites vos propositions !</p>
        )}
      </div>
      {recent.length > 0 ? (
        <ul className="flex shrink-0 flex-wrap items-center justify-center gap-x-6 gap-y-0">
          {recent.map((g, i) => {
            const t = byId(g.teamId)
            return (
              <li key={`${history.length}-${i}`} className="text-5xl leading-tight tabular-nums text-cream/80">
                <span className="font-bold" style={{ color: t?.color }}>{t?.name ?? '?'}</span> {euro(g.value)} {verdictArrow(g.verdict)}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
