import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from '../comparaison/parse-number'
import { picksAt, valueUnit } from './definition'
import { TeamDot } from '@/components/TeamDot'

interface Item { id: string; name: string; image: string }
interface Revealed extends Item { value: number; same?: string[] }

/**
 * Vignette à la hauteur de la rangée, en 4/3 (moins rognée qu'un carré), jusqu'à 44 % de la largeur (on apprend en regardant) :
 * un cadre dimensionné (un fichier cassé ou lent ne décale pas la rangée). L'image entière tient dans le cadre,
 * jamais recadrée (une photo large perdait la tête de l'animal) ; le vide autour est comblé par la même photo, floutée.
 */
const thumbClass = 'relative aspect-[4/3] h-[94%] max-w-[44%] shrink-0 overflow-hidden rounded-xl'

function Thumb({ item, className = thumbClass }: { item: Item; className?: string }) {
  const src = item.image ? mediaUrl(item.image) : ''
  return (
    <span className={`${className} ${src ? 'bg-black' : 'bg-white/10'}`}>
      {/* Image vide (aperçu de l'atelier en cours de saisie) : case neutre, jamais d'<img src="">. */}
      {src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-lg" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain" />
        </>
      ) : null}
    </span>
  )
}

type Results = NonNullable<NonNullable<ScreenViewProps['round']>['team']>['results']

/**
 * Ce que chaque équipe avait mis à ce rang, en miniature à droite de la bonne réponse, sa pastille en haut de l'image.
 * Toujours dans l'ordre des équipes : on suit la même d'une rangée à l'autre. Contour vert : bien placé (égalités comprises).
 */
function TeamPicks({ teams, results, rank, revealed, items, wide }: {
  teams: TeamView[]; results: Results; rank: number; revealed: Revealed[]; items: Item[]
  /** Une seule colonne de cases : toute la place en largeur, les miniatures se suivent sur une ligne. */
  wide: boolean
}) {
  const picks = picksAt(teams.map((t) => t.id), results ?? [], rank, revealed)
  if (picks.length === 0) return null
  // Cases sur deux colonnes : miniatures empilées, pour laisser la largeur au nom.
  const rows = wide || picks.length === 1 ? 1 : picks.length === 2 || picks.length === 4 ? 2 : 3
  return (
    <ul
      aria-label="Réponses des équipes"
      className="grid h-full shrink-0 grid-flow-col place-content-center gap-x-[0.8vw] gap-y-[1.4vh] pb-[0.6vh] pt-[1.4vh]"
      style={{ gridTemplateRows: `repeat(${rows}, ${['58%', '40%', '25%'][rows - 1]})` }}
    >
      {picks.map(({ teamId, id, right }) => {
        const team = teams.find((t) => t.id === teamId)!
        const item = items.find((i) => i.id === id)
        return (
          <li key={teamId} className="relative aspect-[4/3] h-full">
            {item ? (
              <Thumb item={item} className={`absolute inset-0 overflow-hidden rounded-lg ${right ? 'ring-[0.35vh] ring-emerald-400' : 'ring-1 ring-cream/30'}`} />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-cream/40 text-2xl font-bold text-cream/50">–</span>
            )}
            <span className="absolute inset-x-0 top-0 flex -translate-y-1/2 justify-center">
              <TeamDot team={team} mark={null} size="2.2vh" label={`${team.name} : ${item ? `${item.name}${right ? ', bien placé' : ''}` : 'pas de réponse'}`} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const rowClass ='flex h-full min-h-0 min-w-0 items-center gap-3 overflow-hidden rounded-2xl bg-white/10 px-3 py-1'
// Nom toujours en entier : plus petit, il passe à la ligne au besoin (jamais coupé par « … »).
const nameClass = 'min-w-0 flex-1 text-4xl font-bold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]'

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as { prompt?: string; unit?: string; items?: Item[]; revealed?: Revealed[]; final?: boolean }
  const unit = data.unit?.trim()
  const items = data.items ?? []
  const revealed = data.revealed ?? null
  const rows = Math.max(1, items.length > 5 ? Math.ceil(items.length / 2) : items.length)
  const cols = items.length > 5 ? 2 : 1
  // Colonnes de même largeur, quel que soit le contenu (les cases « ? » ne rétrécissent pas leur colonne).
  const grid = { gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }

  const team = round?.team
  const results = team?.results ?? null
  const voteClosed = round?.status === 'closed' && results === null
  const answered = (team?.answered ?? []).map((id) => teams.find((t) => t.id === id)).filter((t): t is TeamView => !!t)

  // Budget de hauteur (h = fenêtre) : marges 96 (p-6 de l'écran + py-6 ici) + consigne 2 lignes 120
  // + ligne d'état / pastilles 2 lignes 120 + gap-4 x 2 = 32 -> 368 px fixes ; grille : gap-y-3 x 4 = 48 px.
  // 1080 px : (1080 - 368 - 48) / 5 = 132 px par rangée ; 720 px : 60 px (88 px pendant la révélation : ni ligne d'état ni son gap).
  // Largeur d'une colonne (2 colonnes, marges latérales 144, gap-x-8) : 1280 px -> 552 ; rang 56 + vignette 58
  // + gaps -> le nom passe à la ligne (plus petit) plutôt que d'être coupé ; la vignette peut prendre 44 % de la largeur.
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-4 overflow-hidden px-12 py-6">
      <div className="flex shrink-0 items-end justify-center gap-4">
        <h1 className="line-clamp-2 min-w-0 text-center text-5xl font-bold leading-tight text-cream">{data.prompt}</h1>
        {unit ? <span className="shrink-0 whitespace-nowrap text-5xl font-bold leading-tight text-gold">({unit})</span> : null}
      </div>
      {/* Pendant la révélation (sans pastilles), pas de ligne d'état : 16 px de plus pour les rangées. */}
      {/* Pas de bilan par équipe à la fin : les points sont comptés sans être montrés (suspense). */}
      {revealed === null ? (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-8 gap-y-2">
          {revealed === null && voteClosed ? <p className="tv-fade-in text-5xl font-bold leading-tight text-gold">Vote terminé</p> : null}
          {revealed === null && !voteClosed && view.step >= 1 ? <Countdown deadline={team?.deadline ?? null} /> : null}
          {revealed === null ? answered.map((t) => <TeamDot key={t.id} team={t} label={`${t.name} a voté`} />) : null}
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
                  <span className="w-10 shrink-0 text-center text-4xl font-bold leading-none text-gold">{r + 1}</span>
                  {it ? (
                    <>
                      <Thumb item={it} />
                      {/* Le nom en entier (il passe à la ligne au besoin), puis la valeur et son unité. */}
                      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[0.8vh]">
                        <span className="min-w-0 text-3xl font-bold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]">{it.name}</span>
                        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="shrink-0 whitespace-nowrap text-4xl font-bold leading-none text-gold">
                            {formatDisplayNumber(it.value)}
                            {unit && valueUnit(unit) ? <span className="ml-2 text-2xl">{valueUnit(unit)}</span> : null}
                          </span>
                        </div>
                      </div>
                      <TeamPicks teams={teams} results={results} rank={r} revealed={revealed} items={items} wide={cols === 1} />
                    </>
                  ) : (
                    <span className="text-5xl font-bold leading-none text-cream/40">?</span>
                  )}
                </div>
              )
            })}
      </div>
    </div>
  )
}
