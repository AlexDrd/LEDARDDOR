import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from '../comparaison/parse-number'
import { countWellPlaced, parseOrder } from './definition'

interface Item { id: string; name: string; image: string }
interface Revealed extends Item { value: number }

/** Pastille compacte. `half` : au plus 2 par ligne (résultat final : 4 équipes sur 2 lignes, noms tronqués). */
function Pill({ team, label, dim, half }: { team: TeamView; label?: string; dim?: boolean; half?: boolean }) {
  return (
    <span
      className={`inline-flex ${half ? 'max-w-[calc(50%-6px)]' : 'max-w-full'} items-center gap-2 rounded-full px-3 py-0 text-5xl font-bold leading-tight text-white ${dim ? 'opacity-60' : ''}`}
      style={{ backgroundColor: team.color }}
    >
      <span className="min-w-0 truncate">{team.name}</span>
      {label ? <span className="shrink-0 tabular-nums">{label}</span> : null}
    </span>
  )
}

const thumbClass = 'h-[8vh] w-[8vh] shrink-0 rounded-xl'

function Thumb({ item }: { item: Item }) {
  // Image vide (aperçu de l'atelier en cours de saisie) : case neutre, jamais d'<img src="">.
  if (!item.image) return <span aria-hidden className={`${thumbClass} bg-white/10`} />
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={mediaUrl(item.image)} alt="" className={`${thumbClass} object-cover`} />
  )
}

const rowClass = 'flex h-full min-h-0 min-w-0 items-center gap-3 overflow-hidden rounded-2xl bg-white/10 px-4'
const nameClass = 'min-w-0 flex-1 truncate text-5xl font-bold leading-none text-white'

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as { prompt?: string; unit?: string; items?: Item[]; revealed?: Revealed[]; final?: boolean }
  const unit = data.unit?.trim()
  const items = data.items ?? []
  const revealed = data.revealed ?? null
  const rows = Math.max(1, items.length > 5 ? Math.ceil(items.length / 2) : items.length)
  const grid = { gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }

  const team = round?.team
  const results = team?.results ?? null
  const voteClosed = round?.status === 'closed' && results === null
  const answered = (team?.answered ?? []).map((id) => teams.find((t) => t.id === id)).filter((t): t is TeamView => !!t)
  const showPills = !!data.final && results !== null

  // Budget de hauteur (h = fenêtre) : marges 96 (p-6 de l'écran + py-6 ici) + consigne 2 lignes 120
  // + ligne d'état / pastilles 2 lignes 120 + gap-4 x 2 = 32 -> 368 px fixes ; grille : gap-y-3 x 4 = 48 px.
  // Pastilles finales : 2 à 4 équipes (createGame), au plus 2 par ligne (max-w 50 %, nom tronqué) -> 2 lignes.
  // 1080 px : (1080 - 368 - 48) / 5 = 132 px par rangée ; 720 px : 60 px (88 px pendant la révélation : ni ligne d'état ni son gap).
  // Largeur d'une colonne (2 colonnes, marges latérales 144, gap-x-8) : 1280 px -> 552 ; rang 56 + vignette 58
  // + gaps 36 + px-4 32 -> ~370 px pour le nom et la valeur : sinon, la valeur passe sous le nom (2 x 48 px).
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-4 overflow-hidden px-12 py-6">
      <div className="flex shrink-0 items-end justify-center gap-4">
        <h1 className="line-clamp-2 min-w-0 text-center text-5xl font-bold leading-tight text-white">{data.prompt}</h1>
        {unit ? <span className="shrink-0 whitespace-nowrap text-5xl font-bold leading-tight text-[#B8864B]">({unit})</span> : null}
      </div>
      {/* Pendant la révélation (sans pastilles), pas de ligne d'état : 16 px de plus pour les rangées. */}
      {revealed === null || showPills ? (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-8 gap-y-2">
          {revealed === null && voteClosed ? <p className="tv-fade-in text-5xl font-bold leading-tight text-[#B8864B]">Vote terminé</p> : null}
          {revealed === null && !voteClosed && view.step >= 1 ? <Countdown deadline={team?.deadline ?? null} /> : null}
          {revealed === null ? answered.map((t) => <Pill key={t.id} team={t} />) : null}
          {showPills ? (
            <div className="tv-fade-in flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-0">
              {results.map((r) => {
                const t = teams.find((x) => x.id === r.teamId)
                if (!t) return null
                return r.answer === null
                  ? <Pill key={r.teamId} team={t} label="—" dim half />
                  : <Pill key={r.teamId} team={t} label={`${countWellPlaced(parseOrder(r.answer), revealed ?? [])}/${items.length}`} half />
              })}
            </div>
          ) : null}
        </div>
      ) : null}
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
                  <span className="w-14 shrink-0 text-center text-5xl font-bold leading-none text-[#B8864B]">{r + 1}</span>
                  {it ? (
                    <>
                      <Thumb item={it} />
                      {/* Nom (au moins 8 caractères) puis valeur ; faute de place, la valeur passe sous le nom. */}
                      <div className="flex min-w-0 flex-1 flex-wrap content-center items-baseline gap-x-3">
                        <span className="min-w-[8ch] max-w-full flex-auto truncate text-5xl font-bold leading-none text-white">{it.name}</span>
                        <span className="whitespace-nowrap text-5xl font-bold leading-none text-[#B8864B]">{formatDisplayNumber(it.value)}</span>
                      </div>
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
