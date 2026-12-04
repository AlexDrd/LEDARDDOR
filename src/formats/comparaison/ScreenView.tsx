import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { formatDisplayNumber } from './parse-number'

type Round = NonNullable<PublicSnapshot['current']>['round']
type Result = NonNullable<NonNullable<NonNullable<Round>['team']>['results']>[number]
interface Side { name: string; image: string; value?: number }

const GOLD = '#B8864B'

function Pill({ team, mark }: { team: TeamView; mark?: '✓' | '✗' }) {
  return (
    <span
      className="inline-flex items-center gap-3 rounded-full px-5 py-0 text-5xl font-bold leading-tight text-white"
      style={{ backgroundColor: team.color }}
    >
      {team.name}
      {mark ? <span aria-label={mark === '✓' ? 'bonne réponse' : 'mauvaise réponse'}>{mark}</span> : null}
    </span>
  )
}

function Card({ letter, side, unit, gold, picks, teams, imgClass }: {
  imgClass: string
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
    <figure className="flex min-h-0 w-1/2 min-w-0 flex-col items-center gap-3">
      {side.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(side.image)} alt={side.name} className={`${imgClass} shrink-0 rounded-3xl object-cover`} style={frame} />
      ) : (
        <div className={`${imgClass} shrink-0 rounded-3xl bg-white/10`} style={frame} />
      )}
      <figcaption className="line-clamp-2 w-full break-words text-center text-5xl font-bold leading-tight text-white">
        <span className="text-[#B8864B]">{letter} · </span>{side.name}
      </figcaption>
      {side.value !== undefined ? (
        <p className="tv-fade-in text-center text-5xl font-bold leading-none text-[#B8864B]">
          {formatDisplayNumber(side.value)}{unit ? ` ${unit}` : ''}
        </p>
      ) : null}
      {picks ? (
        <div className="tv-fade-in flex w-full flex-wrap justify-center gap-2">
          {picks.map((r) => {
            const t = teams.find((x) => x.id === r.teamId)
            return t ? <Pill key={r.teamId} team={t} mark={r.correct ? '✓' : '✗'} /> : null
          })}
        </div>
      ) : null}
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
        <h1 key="prompt" className="tv-fade-in text-center text-8xl font-bold leading-tight text-white">{data.prompt}</h1>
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

  const imgClass = revealed ? 'h-[24vh] w-[24vh]' : 'h-[34vh] w-[34vh]'
  // Budget de hauteur (h = fenêtre), pire cas de la révélation : 4 équipes sur une carte, noms sur 2 lignes.
  // Fixe : marges 48 + en-tête 60 + gaps 16+12+12+12+16 + noms 120 + valeur 60 + pastilles 2 lignes 132 + « Pas de réponse » 60 = 548 px.
  // Image 24vh : 1080 px -> 259 (total 807) ; 720 px -> 173 (total 721, limite). Vote : image 34vh, pas de pastilles de résultat (total <= 760 à 1080).
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-hidden">
      <div className="flex shrink-0 items-center gap-12">
        <p className="text-5xl font-bold leading-tight text-white/80">
          Paire {(data.pairIndex ?? 0) + 1} / {data.pairCount}
        </p>
        {!revealed && voteClosed ? <p className="tv-fade-in text-5xl font-bold leading-tight text-[#B8864B]">Vote terminé</p> : null}
        {!revealed && !voteClosed ? <Countdown deadline={team?.deadline ?? null} /> : null}
        {revealed && data.winner === 'both' ? <p className="tv-fade-in text-5xl font-bold leading-tight text-[#B8864B]">Égalité</p> : null}
      </div>
      <div className="flex min-h-0 items-start justify-center gap-12 px-12 w-full">
        <Card
          imgClass={imgClass} letter="A" side={data.a} unit={data.unit} teams={teams}
          gold={revealed && (data.winner === 'A' || data.winner === 'both')}
          picks={revealed ? results.filter((r) => r.answer === 'A') : undefined}
        />
        <Card
          imgClass={imgClass} letter="B" side={data.b} unit={data.unit} teams={teams}
          gold={revealed && (data.winner === 'B' || data.winner === 'both')}
          picks={revealed ? results.filter((r) => r.answer === 'B') : undefined}
        />
      </div>
      {revealed ? (
        none.length > 0 ? (
          <div className="tv-fade-in flex shrink-0 flex-wrap items-center justify-center gap-3">
            <span className="text-5xl font-bold leading-tight text-white/70">Pas de réponse :</span>
            {none.map((r) => {
              const t = teams.find((x) => x.id === r.teamId)
              return t ? <Pill key={r.teamId} team={t} /> : null
            })}
          </div>
        ) : null
      ) : (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
          {answered.map((t) => <Pill key={t.id} team={t} />)}
        </div>
      )}
    </div>
  )
}
