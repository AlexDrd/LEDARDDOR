import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from '../comparaison/parse-number'
import { isRightAt, parseOrder, valueUnit, wrongAt } from './definition'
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
 * Pastilles des équipes qui avaient mis cet élément à ce rang (une égalité de valeur compte aussi,
 * comme dans le calcul des points).
 */
function RightHere({ teams, results, rank, revealed }: {
  teams: TeamView[]; results: Results; rank: number; revealed: Revealed[]
}) {
  if (!results) return null
  const right = results.flatMap((res) => {
    const ok = res.answer !== null && isRightAt(parseOrder(res.answer), rank, revealed)
    const t = ok ? teams.find((x) => x.id === res.teamId) : undefined
    return t ? [t] : []
  })
  if (right.length === 0) return null
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1" aria-label={`Bien placé par ${right.map((t) => t.name).join(', ')}`}>
      {right.map((t) => (
        <span
          key={t.id}
          title={t.name}
          className="flex h-[3vh] w-[3vh] items-center justify-center rounded-full text-[1.7vh] font-black leading-none text-cream ring-1 ring-cream/60"
          style={{ backgroundColor: t.color }}
        >
          ✓
        </span>
      ))}
    </span>
  )
}

/**
 * Ce que les autres équipes avaient mis à ce rang, en miniature à droite de la bonne réponse,
 * avec leur pastille en haut de l'image (deux équipes, même erreur : une seule miniature, deux pastilles).
 */
function WrongHere({ teams, results, rank, revealed, items, wide }: {
  teams: TeamView[]; results: Results; rank: number; revealed: Revealed[]; items: Item[]
  /** Une seule colonne de cases : toute la place en largeur, les miniatures se suivent sur une ligne. */
  wide: boolean
}) {
  const wrong = wrongAt(results ?? [], rank, revealed).flatMap((w) => { const item = items.find((i) => i.id === w.id); return item ? [{ item, teamIds: w.teamIds }] : [] })
  if (wrong.length === 0) return null
  // Cases sur deux colonnes : miniatures empilées par deux, pour laisser la largeur au nom.
  const rows = wide || wrong.length === 1 ? 1 : 2
  return (
    <ul
      aria-label="Réponses fausses des équipes"
      className="grid h-full shrink-0 grid-flow-col place-content-center gap-x-[0.8vw] gap-y-[1.2vh] py-[1.2vh]"
      style={{ gridTemplateRows: `repeat(${rows}, ${rows === 1 ? '58%' : '43%'})` }}
    >
      {wrong.map(({ item, teamIds }) => (
        <li key={item.id} className="relative aspect-[4/3] h-full">
          <Thumb item={item} className="absolute inset-0 overflow-hidden rounded-lg ring-1 ring-cream/30" />
          <span className="absolute inset-x-0 top-0 flex -translate-y-1/2 justify-center gap-1">
            {teamIds.map((id) => { const t = teams.find((x) => x.id === id); return t ? <TeamDot key={id} team={t} mark={null} size="2.4vh" label={`${t.name} avait mis ${item.name}`} /> : null })}
          </span>
        </li>
      ))}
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
                      {/* Le nom en entier (il passe à la ligne au besoin), puis la valeur et son unité,
                          et en petit les équipes qui avaient mis cet élément à ce rang. */}
                      <div className="flex min-w-0 flex-1 flex-col justify-center gap-[0.8vh]">
                        <span className="min-w-0 text-3xl font-bold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]">{it.name}</span>
                        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="shrink-0 whitespace-nowrap text-4xl font-bold leading-none text-gold">
                            {formatDisplayNumber(it.value)}
                            {unit && valueUnit(unit) ? <span className="ml-2 text-2xl">{valueUnit(unit)}</span> : null}
                          </span>
                          <RightHere teams={teams} results={results} rank={r} revealed={revealed} />
                        </div>
                      </div>
                      <WrongHere teams={teams} results={results} rank={r} revealed={revealed} items={items} wide={cols === 1} />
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
