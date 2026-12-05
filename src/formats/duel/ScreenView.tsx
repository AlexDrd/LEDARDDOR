import { TeamName } from '@/components/TeamName'
import type { CSSProperties } from 'react'
import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { gridColumns, heartsArray } from './view-logic'

const GOLD = 'text-gold'
const TITLES = { orthographe: 'Duel : orthographe', calcul: 'Duel : calcul mental', visages: 'Duel : grille de visages' } as const

interface Data { variant?: keyof typeof TITLES; lives?: number; count?: number; seconds?: number; faces?: { image: string; name?: string }[] }
interface TeamState { teamId: string; lives: number; alive: boolean }

function Photo({ image, className }: { image: string; className: string }) {
  // Image vide (aperçu de l'atelier) : case neutre, jamais d'<img src="">.
  if (!image) return <span aria-hidden className={`${className} bg-white/10`} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(image)} alt="" className={`${className} object-cover`} />
}

function Hearts({ lives, max }: { lives: number; max: number }) {
  return (
    <span className="inline-flex gap-1 text-5xl leading-none" aria-label={`${lives} vie${lives > 1 ? 's' : ''}`}>
      {heartsArray(lives, max).map((full, i) => <span key={i} aria-hidden>{full ? '❤️' : '🖤'}</span>)}
    </span>
  )
}

function TeamRow({ team, state, max, turn }: { team: TeamView | undefined; state: TeamState; max: number; turn: boolean }) {
  const color = team?.color ?? '#888'
  return (
    <li
      className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl px-5 py-2 ${state.alive ? '' : 'opacity-40 grayscale'} ${turn ? 'scale-105' : ''}`}
      style={turn ? { backgroundColor: color, boxShadow: '0 0 0 6px #fff' } : { boxShadow: `inset 0 0 0 4px ${color}` }}
    >
      <span className="max-w-full truncate text-5xl font-bold leading-tight text-cream">{team?.name ?? '?'}</span>
      {state.alive ? <Hearts lives={state.lives} max={max} /> : <span className="text-5xl font-bold leading-tight text-cream">Éliminée</span>}
    </li>
  )
}

function Teams({ states, teams, max, turnId }: { states: TeamState[]; teams: TeamView[]; max: number; turnId: string | null }) {
  return (
    <ul className="flex shrink-0 flex-wrap items-stretch justify-center gap-4">
      {states.map((s) => <TeamRow key={s.teamId} team={teams.find((t) => t.id === s.teamId)} state={s} max={max} turn={s.teamId === turnId && s.alive} />)}
    </ul>
  )
}

interface Tile { image: string; name?: string; shown: boolean }

/**
 * Grille de visages : 30 cases au plus, sans défilement. Le conteneur prend la hauteur restante
 * (flex-1) et la case est dimensionnée dessus : min(hauteur / rangées, largeur / colonnes, plafond).
 */
function FacesGrid({ tiles, cap = '11vh' }: { tiles: Tile[]; cap?: string }) {
  const cols = gridColumns(tiles.length)
  const rows = Math.max(1, Math.ceil(tiles.length / cols))
  const gap = '1vh'
  const size = `min(calc((100cqh - ${rows - 1} * ${gap}) / ${rows}), calc((100cqw - ${cols - 1} * ${gap}) / ${cols}), ${cap})`
  return (
    <div className="flex min-h-0 w-full flex-1 items-center justify-center" style={{ containerType: 'size' }}>
      <div
        className="grid"
        style={{ '--s': size, gap, gridTemplateColumns: `repeat(${cols}, var(--s))`, gridAutoRows: 'var(--s)' } as CSSProperties}
      >
        {tiles.map((t, i) =>
          t.shown ? (
            <div key={i} className="tv-fade-in relative overflow-hidden rounded-xl bg-white/10">
              <Photo image={t.image} className="h-full w-full" />
              {t.name ? <span className="absolute inset-x-0 bottom-0 line-clamp-2 break-words bg-black/70 px-1 text-center font-bold leading-tight text-cream" style={{ fontSize: 'clamp(10px, calc(var(--s) * 0.17), 22px)' }}>{t.name}</span> : null}
            </div>
          ) : (
            <div key={i} className="flex items-center justify-center rounded-xl bg-white/10 font-bold text-cream/60" style={{ fontSize: 'calc(var(--s) * 0.5)' }}>?</div>
          ),
        )}
      </div>
    </div>
  )
}

export function ScreenView({ view, round, teams, stepStartedAt }: ScreenViewProps) {
  const data = view.data as Data
  const variant = data.variant ?? 'orthographe'
  const faces = variant === 'visages'
  const max = data.lives ?? 1
  const duel = round?.duel
  const states: TeamState[] = duel?.teams ?? teams.map((t) => ({ teamId: t.id, lives: max, alive: true }))
  const wrap = 'flex h-full min-h-0 w-full flex-col items-center gap-4 overflow-hidden px-12 py-6'
  // Étapes : 0 présentation, (visages : 1 mémorisation), puis duel, puis résultat.
  const playStep = faces ? 2 : 1
  const phase = view.step === 0 ? 'intro' : faces && view.step === 1 ? 'memo' : view.step === playStep ? 'play' : 'result'
  const images = data.faces ?? []

  if (phase === 'intro' || (phase !== 'memo' && !duel)) {
    return (
      <div className={`${wrap} justify-center`}>
        <h1 className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream">{TITLES[variant]}</h1>
        {faces ? <p className={`shrink-0 text-center text-6xl font-bold leading-tight ${GOLD}`}>Mémorisez la grille !</p> : null}
        <Teams states={states} teams={teams} max={max} turnId={null} />
      </div>
    )
  }

  if (phase === 'memo') {
    const deadline = stepStartedAt != null && data.seconds ? stepStartedAt + data.seconds * 1000 : null
    return (
      <div className={wrap}>
        <div className="flex shrink-0 items-center justify-center gap-8">
          <h1 className={`text-6xl font-bold leading-tight ${GOLD}`}>Mémorisez la grille !</h1>
          <Countdown deadline={deadline} className="text-6xl font-bold tabular-nums text-cream" />
        </div>
        <FacesGrid tiles={images.map((f) => ({ image: f.image, shown: true }))} />
      </div>
    )
  }

  const winner = duel?.winnerTeamId ? teams.find((t) => t.id === duel.winnerTeamId) : undefined
  const last = duel?.last
  const lastTeam = last ? teams.find((t) => t.id === last.teamId) : undefined
  const cited = new Map((duel?.cited ?? []).map((c) => [c.index, c]))
  const citedTiles: Tile[] = Array.from({ length: data.count ?? 0 }, (_, i) => {
    const c = cited.get(i)
    return c ? { image: c.image, name: c.name, shown: true } : { image: '', shown: false }
  })
  const lastBlock = last ? (
    <div key={`${duel?.n}-${last.ok}`} className="tv-fade-in flex shrink-0 items-center gap-6">
      <span className="text-9xl leading-none" aria-hidden>{last.ok ? '✅' : '❌'}</span>
      <div className="flex flex-col items-start">
        <span className="text-5xl font-bold leading-tight" style={{ color: lastTeam?.color }}>{lastTeam?.name}</span>
        <span className={`line-clamp-2 max-w-[80vw] break-words font-bold leading-tight text-cream ${last.text.length > 20 ? 'text-6xl' : 'text-7xl'}`}>{last.text}</span>
      </div>
    </div>
  ) : null

  if (phase === 'result' || round?.status === 'closed') {
    const atResult = phase === 'result'
    // Visages : au résultat la grille complète avec noms ; sinon (manche fermée à l'étape de jeu) les cases citées.
    const fullTiles: Tile[] | null = !faces ? null : images.length ? images.map((f) => ({ image: f.image, name: f.name, shown: true })) : citedTiles
    return (
      <div className={wrap}>
        {winner ? (
          <p className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream">L&apos;équipe <TeamName team={winner} /> remporte le duel !</p>
        ) : (
          <p className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream/80">Pas de gagnant</p>
        )}
        <Teams states={states} teams={teams} max={max} turnId={null} />
        {!atResult ? lastBlock : null}
        {fullTiles ? <FacesGrid tiles={fullTiles} cap={atResult ? '13vh' : '11vh'} /> : null}
      </div>
    )
  }

  // Duel en cours.
  return (
    <div className={wrap}>
      <Teams states={states} teams={teams} max={max} turnId={duel?.turnTeamId ?? null} />
      <div className="flex min-h-0 shrink-0 flex-col items-center justify-center gap-1 text-center">
        {lastBlock ?? <p className="text-5xl font-bold leading-tight text-cream/70">C&apos;est parti !</p>}
        {duel?.exhausted ? <p className="text-5xl font-bold leading-tight text-cream/80">Plus d&apos;items</p> : null}
      </div>
      {faces ? <FacesGrid tiles={citedTiles} /> : null}
    </div>
  )
}
