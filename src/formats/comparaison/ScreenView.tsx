import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from './parse-number'
import { FinderIcon } from '@/components/AvatarIcon'
import { TeamDot } from '@/components/TeamDot'

type Round = NonNullable<PublicSnapshot['current']>['round']
type Result = NonNullable<NonNullable<NonNullable<Round>['team']>['results']>[number]
interface Side { name: string; image: string; value?: number }

const GOLD = '#C9A24B'

function Card({ letter, side, unit, gold, picks, teams }: {
  letter: 'A' | 'B'
  side: Side
  unit?: string
  gold: boolean
  picks?: Result[]
  teams: TeamView[]
}) {
  // Même cadre (or pour le gagnant) qu'il y ait une image ou une case vide.
  const frame = { border: `8px solid ${gold ? GOLD : 'rgba(255,255,255,0.25)'}`, boxShadow: gold ? `0 0 48px ${GOLD}` : undefined }
  return (
    // Sous-grille : photo, nom, valeur et pastilles alignés d'une carte à l'autre (les deux photos ont toujours la même taille).
    <figure className="row-span-4 grid min-h-0 min-w-0 grid-rows-subgrid justify-items-center gap-y-3">
      {/* La photo entière (jamais rognée) dans un grand cadre qui prend toute la place libre ; ses bords sont
          comblés par la même photo, floutée. */}
      <div className="relative h-full min-h-0 w-full overflow-hidden rounded-3xl bg-white/10" style={frame}>
        {side.image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(side.image)} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(side.image)} alt={side.name} className="absolute inset-0 h-full w-full object-contain" />
          </>
        ) : null}
      </div>
      <figcaption className="w-full shrink-0 text-center text-4xl font-bold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]">
        <span className="text-gold">{letter} · </span>{side.name}
      </figcaption>
      {/* Valeur et pastilles : leur place est réservée dès le départ, la photo ne bouge pas à la révélation. */}
      <p className="h-12 shrink-0 text-center text-5xl font-bold leading-none text-gold">
        {side.value === undefined ? null : (
          <span className="tv-fade-in">{formatDisplayNumber(side.value)}{unit ? ` ${unit}` : ''}</span>
        )}
      </p>
      <div className="flex min-h-[5vh] w-full shrink-0 flex-wrap content-start items-start justify-center gap-2">
        {picks?.map((r) => {
          const t = teams.find((x) => x.id === r.teamId)
          return t ? <span key={r.teamId} className="tv-fade-in inline-flex items-center gap-1">{r.correct ? <FinderIcon player={r.player} size="5vh" /> : null}<TeamDot team={t} mark={r.correct ? '✓' : '✗'} label={`${t.name} : ${r.correct ? 'bonne réponse' : 'mauvaise réponse'}`} /></span> : null
        })}
      </div>
    </figure>
  )
}

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as {
    prompt?: string; pairIndex?: number; pairCount?: number
    a?: Side; b?: Side; unit?: string; winner?: 'A' | 'B' | 'both'
  }

  if (view.step <= 0 || !data.a || !data.b) {
    return (
      <div className="flex h-full min-h-0 w-full items-center justify-center overflow-hidden px-16">
        <h1 key="prompt" className="tv-fade-in text-center text-8xl font-bold leading-tight text-cream">{data.prompt}</h1>
      </div>
    )
  }

  const team = round?.team
  const results = team?.results ?? null
  const revealed = results !== null && data.winner !== undefined
  // Manche fermée mais pas encore révélée : plus de compte à rebours.
  const voteClosed = round?.status === 'closed' && results === null
  const answered = (team?.answered ?? []).map((id) => teams.find((t) => t.id === id)).filter((t): t is TeamView => !!t)
  const none = results?.filter((r) => r.answer === null) ?? []

  // Les photos prennent toute la hauteur libre (flex-1) : en-tête, noms, valeurs et pastilles gardent leur taille.
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-4 overflow-hidden px-12 py-6">
      <div className="flex h-[3.75rem] w-full shrink-0 items-center justify-center gap-10">
        {data.prompt ? <h1 className="line-clamp-1 min-w-0 text-5xl font-bold leading-tight text-cream">{data.prompt}</h1> : null}
        <p className="shrink-0 text-4xl font-bold leading-tight text-cream/70">
          {(data.pairIndex ?? 0) + 1} / {data.pairCount}
        </p>
        {!revealed && voteClosed ? <p className="tv-fade-in shrink-0 text-5xl font-bold leading-tight text-gold">Vote terminé</p> : null}
        {!revealed && !voteClosed ? <Countdown deadline={team?.deadline ?? null} /> : null}
        {revealed && data.winner === 'both' ? <p className="tv-fade-in shrink-0 text-5xl font-bold leading-tight text-gold">Égalité</p> : null}
      </div>
      <div className="grid min-h-0 w-full flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)_auto_auto_auto] gap-x-12">
        <Card
          letter="A" side={data.a} unit={data.unit} teams={teams}
          gold={revealed && (data.winner === 'A' || data.winner === 'both')}
          picks={revealed ? results.filter((r) => r.answer === 'A') : undefined}
        />
        <Card
          letter="B" side={data.b} unit={data.unit} teams={teams}
          gold={revealed && (data.winner === 'B' || data.winner === 'both')}
          picks={revealed ? results.filter((r) => r.answer === 'B') : undefined}
        />
      </div>
      {/* Rangée du bas de hauteur fixe : l'arrivée des votes ne pousse pas les photos. */}
      <div className="flex h-[6vh] shrink-0 flex-wrap items-center justify-center gap-3 overflow-hidden">
        {revealed ? (
          none.length > 0 ? (
            <div className="tv-fade-in flex flex-wrap items-center justify-center gap-3">
              <span className="text-4xl font-bold leading-tight text-cream/60">Pas de réponse</span>
              {none.map((r) => {
                const t = teams.find((x) => x.id === r.teamId)
                return t ? <TeamDot key={r.teamId} team={t} mark="—" dim size="4vh" /> : null
              })}
            </div>
          ) : null
        ) : (
          answered.map((t) => <TeamDot key={t.id} team={t} label={`${t.name} a voté`} />)
        )}
      </div>
    </div>
  )
}
