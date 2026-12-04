import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from '../comparaison/parse-number'
import { countWellPlaced, parseOrder } from './definition'

interface Item { id: string; name: string; image: string }
interface Revealed extends Item { value: number }

function Pill({ team, label }: { team: TeamView; label?: string }) {
  return (
    <span
      className="inline-flex items-center gap-3 rounded-full px-5 py-0 text-5xl font-bold leading-tight text-white"
      style={{ backgroundColor: team.color }}
    >
      {team.name}
      {label ? <span className="tabular-nums">{label}</span> : null}
    </span>
  )
}

function Thumb({ item }: { item: Item }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={mediaUrl(item.image)} alt="" className="h-[8vh] w-[8vh] shrink-0 rounded-xl object-cover" />
  )
}

const rowClass = 'flex h-full min-h-0 min-w-0 items-center gap-4 overflow-hidden rounded-2xl bg-white/10 px-4'
const nameClass = 'min-w-0 flex-1 truncate text-5xl font-bold leading-none text-white'

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as { prompt?: string; unit?: string; items?: Item[]; revealed?: Revealed[]; final?: boolean }
  const items = data.items ?? []
  const revealed = data.revealed ?? null
  const unit = data.unit ? ` ${data.unit}` : ''
  const rows = Math.max(1, items.length > 5 ? Math.ceil(items.length / 2) : items.length)
  const grid = { gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }

  const team = round?.team
  const results = team?.results ?? null
  const voteClosed = round?.status === 'closed' && results === null
  const answered = (team?.answered ?? []).map((id) => teams.find((t) => t.id === id)).filter((t): t is TeamView => !!t)
  const showPills = !!data.final && results !== null

  // Budget de hauteur (h = fenêtre) : marges 48 + consigne 2 lignes 120 + ligne d'état/pastilles 2 lignes 132 + gaps 32 = 332 px fixes.
  // Reste pour 5 rangées : 1080 px -> 748 (149 chacune), 720 px -> 388 (77 chacune ; texte 48 px, vignette 8vh = 58 px).
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-4 overflow-hidden px-12 py-6">
      <h1 className="line-clamp-2 shrink-0 text-center text-5xl font-bold leading-tight text-white">{data.prompt}</h1>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-8 gap-y-2">
        {revealed === null && voteClosed ? <p className="tv-fade-in text-5xl font-bold leading-tight text-[#B8864B]">Vote terminé</p> : null}
        {revealed === null && !voteClosed && view.step >= 1 ? <Countdown deadline={team?.deadline ?? null} /> : null}
        {revealed === null ? answered.map((t) => <Pill key={t.id} team={t} />) : null}
        {showPills ? (
          <div className="tv-fade-in flex flex-wrap items-center justify-center gap-3">
            {results.map((r) => {
              const t = teams.find((x) => x.id === r.teamId)
              if (!t) return null
              return <Pill key={r.teamId} team={t} label={r.answer === null ? 'Pas de réponse' : `${countWellPlaced(parseOrder(r.answer), revealed ?? [])} / ${items.length}`} />
            })}
          </div>
        ) : null}
      </div>
      <div className="grid min-h-0 flex-1 grid-flow-col gap-x-8 gap-y-3" style={grid}>
        {revealed === null
          ? items.map((item) => (
              <div key={item.id} className={rowClass}>
                <Thumb item={item} />
                <span className={nameClass}>{item.name}</span>
              </div>
            ))
          : items.map((_, r) => {
              const it = revealed[r]
              const last = r === revealed.length - 1 && !data.final
              return (
                <div key={it ? it.id : `?${r}`} className={`${rowClass} ${last ? 'tv-fade-in' : ''}`}>
                  <span className="w-20 shrink-0 text-center text-5xl font-bold leading-none text-[#B8864B]">{r + 1}</span>
                  {it ? (
                    <>
                      <Thumb item={it} />
                      <span className={nameClass}>{it.name}</span>
                      <span className="shrink-0 whitespace-nowrap text-5xl font-bold leading-none text-[#B8864B]">{formatDisplayNumber(it.value)}{unit}</span>
                    </>
                  ) : (
                    <span className="text-5xl font-bold leading-none text-white/40">?</span>
                  )}
                </div>
              )
            })}
      </div>
    </div>
  )
}
