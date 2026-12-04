import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'

type Round = NonNullable<PublicSnapshot['current']>['round']
type Result = NonNullable<NonNullable<NonNullable<Round>['team']>['results']>[number]
interface Side { name: string; image: string; value?: number }

const GOLD = '#B8864B'

function Pill({ team, mark }: { team: TeamView; mark?: '✓' | '✗' }) {
  return (
    <span
      className="inline-flex items-center gap-3 rounded-full px-6 py-1 text-4xl font-bold leading-tight text-white"
      style={{ backgroundColor: team.color }}
    >
      {team.name}
      {mark ? <span aria-label={mark === '✓' ? 'bonne réponse' : 'mauvaise réponse'}>{mark}</span> : null}
    </span>
  )
}

function Card({ letter, side, unit, gold, picks, teams }: {
  letter: 'A' | 'B'
  side: Side
  unit?: string
  gold: boolean
  picks?: Result[]
  teams: TeamView[]
}) {
  return (
    <figure className="flex min-h-0 flex-col items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mediaUrl(side.image)}
        alt={side.name}
        className="h-[36vh] w-[36vh] shrink-0 rounded-3xl object-cover"
        style={{ border: `8px solid ${gold ? GOLD : 'rgba(255,255,255,0.25)'}`, boxShadow: gold ? `0 0 48px ${GOLD}` : undefined }}
      />
      <figcaption className="text-center text-5xl font-bold leading-tight text-white">
        <span className="text-[#B8864B]">{letter} · </span>{side.name}
      </figcaption>
      {side.value !== undefined ? (
        <p key="value" className="tv-fade-in text-center text-5xl font-bold leading-none text-[#B8864B]">
          {side.value}{unit ? ` ${unit}` : ''}
        </p>
      ) : null}
      {picks ? (
        <div key="picks" className="tv-fade-in flex flex-wrap justify-center gap-2">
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
  const answered = (team?.answered ?? []).map((id) => teams.find((t) => t.id === id)).filter((t): t is TeamView => !!t)
  const none = results?.filter((r) => r.answer === null) ?? []

  // Budget de hauteur (h = hauteur de la fenêtre) : marges 48 + en-tête 72 + écarts 16×2 + image 36vh + nom 60 + valeur 60
  // + pastilles (2 lignes max, 100) + 3 gaps de 12. 1080 px -> ~ 800 ; 864 px -> ~ 700. Tout tient sans défilement.
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-hidden">
      <div className="flex shrink-0 items-center gap-12">
        <p className="text-5xl font-bold leading-tight text-white/80">
          Paire {(data.pairIndex ?? 0) + 1} / {data.pairCount}
        </p>
        {!revealed ? <Countdown deadline={team?.deadline ?? null} /> : null}
      </div>
      <div className="flex min-h-0 items-start justify-center gap-24">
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
      {revealed ? (
        none.length > 0 ? (
          <div key="none" className="tv-fade-in flex shrink-0 flex-wrap items-center justify-center gap-3">
            <span className="text-4xl font-bold text-white/70">Pas de réponse :</span>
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
