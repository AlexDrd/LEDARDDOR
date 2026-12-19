'use client'

import { FinderIcon } from '@/components/AvatarIcon'
import { TeamName } from '@/components/TeamName'
import type { CSSProperties } from 'react'
import type { TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown, useRemaining } from '@/components/Countdown'
import { gridColumns, heartsArray } from './view-logic'
import { MonkeyHead } from '@/components/theme/MonkeyHead'

const GOLD = 'text-gold'
const TITLES = { orthographe: 'Duel : orthographe', calcul: 'Duel : calcul mental', visages: 'Duel : grille de visages' } as const

interface Data { variant?: keyof typeof TITLES; lives?: number; count?: number; seconds?: number; /** Bonus de la roue : vies de départ par équipe (absent : `lives` pour toutes). */ teamLives?: Record<string, number>; faces?: { image: string; name?: string }[] }
interface TeamState { teamId: string; lives: number; alive: boolean; found?: number }

/**
 * Photo entière et centrée, jamais rognée (un gros plan serré rendait certains visages méconnaissables),
 * sur fond sombre : pas de flou, la grille peut compter 30 cases sur le navigateur d'une télé.
 */
function Photo({ image, className }: { image: string; className: string }) {
  // Image vide (aperçu de l'atelier) : case neutre, jamais d'<img src="">.
  if (!image) return <span aria-hidden className={`${className} block bg-white/10`} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(image)} alt="" className={`${className} bg-black/60 object-contain`} />
}

/** Vies en petites têtes de singe de la statuette : une tête perdue devient grise et pâle. */
function Hearts({ lives, max, small }: { lives: number; max: number; small?: boolean }) {
  return (
    <span className="inline-flex gap-2" aria-label={`${lives} vie${lives > 1 ? 's' : ''}`}>
      {heartsArray(lives, max).map((full, i) => (
        <MonkeyHead key={i} className={`${small ? 'h-10' : 'h-14'} transition duration-700 ${full ? '' : 'scale-75 opacity-25 grayscale'}`} />
      ))}
    </span>
  )
}

/** Course : bonnes réponses, têtes de singe qui s'allument une à une jusqu'au nombre à atteindre (4 pour un BO7). */
function Points({ found, target, small }: { found: number; target: number; small?: boolean }) {
  return (
    <span className="inline-flex gap-2" aria-label={`${found} bonne${found > 1 ? 's' : ''} réponse${found > 1 ? 's' : ''} sur ${target}`}>
      {Array.from({ length: Math.max(target, found) }, (_, i) => (
        <MonkeyHead key={i} className={`${small ? 'h-10' : 'h-14'} transition duration-700 ${i < found ? 'scale-110' : 'scale-75 opacity-25 grayscale'}`} />
      ))}
    </span>
  )
}

/**
 * Historique, le plus récent d'abord. Course : le calcul et l'équipe qui a trouvé (ou « personne »).
 * Orthographe (`ok` présent) : le mot et l'équipe qui l'a épelé, barré en rouge si faute.
 */
function RaceLog({ log, teams }: { log: { text: string; teamId: string | null; ok?: boolean }[]; teams: TeamView[] }) {
  if (log.length === 0) return null
  const shown = log.map((entry, i) => ({ ...entry, n: i })).reverse().slice(0, 12)
  return (
    <ol className="grid w-full shrink-0 grid-cols-3 gap-3">
      {shown.map((e) => {
        const team = e.teamId ? teams.find((t) => t.id === e.teamId) : undefined
        return (
          <li
            key={e.n}
            className={`flex min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-2 ${e.ok === false ? 'border-red-400/40 bg-red-950/50' : 'border-gold/25 bg-black/30'} ${e.n === log.length - 1 ? 'tv-fade-in' : ''}`}
          >
            <span className={`truncate text-3xl font-bold tabular-nums ${e.ok === false ? 'text-cream/60 line-through decoration-red-500 decoration-4' : 'text-cream'}`}>
              {e.ok === undefined ? null : <span aria-label={e.ok ? 'bien écrit' : 'faute'} className="mr-2">{e.ok ? '✓' : '✗'}</span>}
              {e.text}
            </span>
            {team ? <span className="shrink-0 text-2xl"><TeamName team={team} /></span> : <span className="shrink-0 font-elegant text-2xl italic text-cream/50">personne</span>}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Orthographe : tous les mots épelés, dans l'ordre, en pastilles compactes (point de la couleur de l'équipe,
 * mot barré en rouge si faute). Le dernier arrive quand le mot annoncé en haut l'a rejoint.
 */
function SpellLog({ log, teams }: { log: { text: string; teamId: string | null; ok?: boolean }[]; teams: TeamView[] }) {
  if (log.length === 0) return <div className="min-h-0 flex-1" />
  const size = log.length > 40 ? 'text-xl px-3 py-1' : log.length > 20 ? 'text-2xl px-3.5 py-1.5' : 'text-3xl px-4 py-2'
  return (
    <ol className="flex min-h-0 w-full flex-1 flex-wrap content-start justify-center gap-2.5 overflow-hidden" aria-label="Mots épelés">
      {log.map((e, i) => {
        const team = e.teamId ? teams.find((t) => t.id === e.teamId) : undefined
        return (
          <li
            key={i}
            className={`flex items-center gap-2.5 rounded-full border font-bold ${size} ${e.ok === false ? 'border-red-400/50 bg-red-950/60 text-cream/55 line-through decoration-red-500 decoration-[3px]' : 'border-gold/25 bg-black/30 text-cream'} ${i === log.length - 1 ? 'spell-land' : ''}`}
          >
            <span aria-hidden className="h-[0.7em] w-[0.7em] shrink-0 rounded-full ring-2 ring-cream/40" style={{ backgroundColor: team?.color ?? '#888' }} />
            <span className="sr-only">{team?.name ?? '?'} : {e.ok === false ? 'faute' : 'bien écrit'},</span>
            {e.text}
          </li>
        )
      })}
    </ol>
  )
}

function TeamRow({ team, state, max, turn, compact, race, many, start }: { team: TeamView | undefined; state: TeamState; max: number; turn: boolean; compact?: boolean; race?: boolean; many?: boolean; start?: number }) {
  const color = team?.color ?? '#888'
  return (
    <li
      className={`flex min-w-0 items-center rounded-2xl ${compact ? 'flex-row justify-center gap-4 px-5 py-1.5' : 'flex-col gap-1 px-5 py-2'} ${state.alive ? '' : 'opacity-40 grayscale'}`}
      style={{ gridColumn: `${start ?? 'auto'} / span 2`, ...(turn ? { backgroundColor: color, boxShadow: '0 0 0 4px #fff' } : { boxShadow: `inset 0 0 0 3px ${color}` }) }}
    >
      <span className={`max-w-full truncate font-bold leading-tight text-cream ${compact || many ? 'text-4xl' : 'text-5xl'}`}>{team?.name ?? '?'}</span>
      {race ? <Points found={state.found ?? 0} target={max} small={compact} />
        : state.alive ? <Hearts lives={state.lives} max={max} small={compact} /> : <span className="text-4xl font-bold leading-tight text-cream">Éliminée</span>}
    </li>
  )
}

function Teams({ states, teams, max, turnId, compact, race }: { states: TeamState[]; teams: TeamView[]; max: number | Record<string, number>; turnId: string | null; compact?: boolean; race?: boolean }) {
  // Cadres tous de la même taille, calés sur le nom le plus long ; au-delà d'une ligne, des rangées équilibrées.
  const perRow = compact ? 3 : 4
  const cols = Math.ceil(states.length / Math.ceil(states.length / perRow)) || 1
  // Chaque cadre occupe deux demi-colonnes : une dernière rangée incomplète peut ainsi être centrée.
  const rest = states.length % cols
  return (
    <ul className="grid w-fit max-w-full shrink-0 auto-rows-fr gap-4" style={{ gridTemplateColumns: `repeat(${cols * 2}, minmax(0, 1fr))` }}>
      {states.map((s, i) => <TeamRow key={s.teamId} team={teams.find((t) => t.id === s.teamId)} state={s} max={typeof max === 'number' ? max : (max[s.teamId] ?? 1)} turn={s.teamId === turnId && s.alive} compact={compact} race={race} many={states.length > 3} start={rest > 0 && i === states.length - rest ? cols - rest + 1 : undefined} />)}
    </ul>
  )
}

/**
 * Dernier jugement, sobre : « ÉQUIPE a trouvé Blanche Gardin » sur une ligne (visages),
 * ou le mot en grand dessous (orthographe). Hauteur fixe pour que la grille ne saute pas.
 */
function LastLine({ last, team, big, n, turn }: {
  last: { ok: boolean; text: string } | null | undefined; team: TeamView | undefined; big: boolean; n: number; turn?: TeamView
}) {
  if (!last) {
    // Premier tour : qui commence (désigné par l'appli, chacun son tour d'une partie à l'autre).
    return (
      <div className={`tv-fade-in flex items-center justify-center text-center ${big ? 'flex-col gap-1' : 'gap-6'}`}>
        <p className="text-3xl tracking-[0.4em] text-gold-light">C&apos;EST PARTI !</p>
        {turn ? <p className={`flex flex-wrap items-baseline justify-center gap-x-4 font-bold text-cream ${big ? 'text-5xl' : 'text-4xl'}`}><span>À</span> <TeamName team={turn} /> <span className="whitespace-nowrap">de commencer&nbsp;!</span></p> : null}
      </div>
    )
  }
  if (big) {
    // Orthographe : le mot en grand, qui descend rejoindre l'historique ; puis à qui le tour.
    return (
      <div key={`last-${n}`} className="relative flex w-full flex-col items-center justify-center text-center">
        <div className="spell-fly flex flex-col items-center gap-2">
          <p className="flex flex-wrap items-baseline justify-center gap-x-4 text-4xl text-cream/85">
            {team ? <TeamName team={team} /> : null}
            <span>{last.ok ? 'a bien épelé' : 's’est trompée…'}</span>
          </p>
          <p className={`line-clamp-1 max-w-[80vw] font-display text-7xl font-black leading-tight ${last.ok ? 'gold-text' : 'text-cream/50 line-through decoration-red-500'}`}>{last.text}</p>
        </div>
        {turn ? (
          <p className="spell-next absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-baseline justify-center gap-x-4 text-4xl text-cream/85">
            <span>À</span> <TeamName team={turn} /> <span className="whitespace-nowrap">d&apos;épeler&nbsp;!</span>
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <div key={`last-${n}`} className="tv-fade-in flex flex-col items-center gap-2 text-center">
      <p className="flex flex-wrap items-baseline justify-center gap-x-4 text-4xl text-cream/85">
        {team ? <TeamName team={team} /> : null}
        <span>{last.ok ? 'a trouvé' : 's’est trompée…'}</span>
        {!big && last.ok ? <span className="font-elegant text-5xl font-bold italic text-gold-light">{last.text}</span> : null}
      </p>
      {big ? (
        <p className={`line-clamp-1 max-w-[80vw] font-display text-8xl font-black leading-tight ${last.ok ? 'gold-text' : 'text-cream/50 line-through decoration-red-500'}`}>{last.text}</p>
      ) : null}
    </div>
  )
}

interface Tile {
  image: string; name?: string; shown: boolean; fresh?: boolean
  /** Couleur de l'équipe qui a trouvé ce visage. */
  dot?: string
  /** Duel fini : visage que personne n'a trouvé (cadre distinct). */
  missed?: boolean
}

/** Mémorisation : la grille complète, puis elle disparaît d'elle-même à la fin du temps (cases « ? »). */
function Memo({ wrap, deadline, images }: { wrap: string; deadline: number | null; images: { image: string }[] }) {
  const left = useRemaining(deadline)
  const over = left === 0
  return (
    <div className={wrap}>
      <div className="flex shrink-0 items-center justify-center gap-8">
        <h1 className={`text-6xl font-bold leading-tight ${GOLD}`}>{over ? 'À vous de jouer !' : 'Mémorisez la grille !'}</h1>
        {over ? null : <Countdown remaining={left} className="text-6xl font-bold tabular-nums text-cream" />}
      </div>
      <FacesGrid tiles={images.map((f) => ({ image: f.image, shown: !over }))} />
    </div>
  )
}

/**
 * Grille de visages : 30 cases au plus, sans défilement. Le conteneur prend la hauteur restante
 * (flex-1) et la case est dimensionnée dessus : min(hauteur / rangées, largeur / colonnes, plafond).
 */
function FacesGrid({ tiles, cap = '24vh' }: { tiles: Tile[]; cap?: string }) {
  const cols = gridColumns(tiles.length)
  const rows = Math.max(1, Math.ceil(tiles.length / cols))
  const gap = '1.2vh'
  const size = `min(calc((100cqh - ${rows - 1} * ${gap}) / ${rows}), calc((100cqw - ${cols - 1} * ${gap}) / ${cols}), ${cap})`
  return (
    <div className="flex min-h-0 w-full flex-1 items-center justify-center" style={{ containerType: 'size' }}>
      {/* Rangées centrées (la dernière, incomplète, aussi) ; chaque case garde sa place d'une étape à l'autre. */}
      <div
        className="flex flex-wrap justify-center"
        style={{ '--s': size, gap, width: `calc(${cols} * var(--s) + ${cols - 1} * ${gap})` } as CSSProperties}
      >
        {tiles.map((t, i) =>
          t.shown ? (
            <div
              key={i}
              style={{ width: 'var(--s)', height: 'var(--s)' }}
              className={`tv-fade-in relative overflow-hidden rounded-xl bg-white/10 ${t.fresh ? 'ring-4 ring-gold-light shadow-[0_0_30px_rgba(232,199,122,0.7)]' : t.missed ? 'ring-[5px] ring-red-500 shadow-[0_0_24px_rgba(239,68,68,0.55)]' : 'ring-1 ring-gold/30'}`}
            >
              <Photo image={t.image} className="h-full w-full" />
              {t.dot ? (
                <span
                  aria-hidden
                  className="absolute left-[6%] top-[6%] rounded-full ring-2 ring-white/90 shadow-[0_1px_4px_rgba(0,0,0,0.7)]"
                  style={{ backgroundColor: t.dot, width: 'calc(var(--s) * 0.1)', height: 'calc(var(--s) * 0.1)' }}
                />
              ) : null}
              {t.name ? <span className={`absolute inset-x-0 bottom-0 line-clamp-2 break-words bg-gradient-to-t px-1 py-0.5 text-center font-bold leading-tight text-cream ${t.missed ? 'from-red-950/95 to-red-900/70' : 'from-black/90 to-black/50'}`} style={{ fontSize: 'clamp(11px, calc(var(--s) * 0.13), 28px)' }}>{t.name}</span> : null}
            </div>
          ) : (
            <div key={i} className="flex items-center justify-center rounded-xl border border-gold/20 bg-black/25 font-display font-black text-gold/30" style={{ width: 'var(--s)', height: 'var(--s)', fontSize: 'calc(var(--s) * 0.4)' }}>?</div>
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
  const states: TeamState[] = duel?.teams ?? teams.map((t) => ({ teamId: t.id, lives: data.teamLives?.[t.id] ?? max, alive: true }))
  const wrap = 'flex h-full min-h-0 w-full flex-col items-center gap-4 overflow-hidden px-12 py-6'
  // Étapes : 0 présentation, (visages : 1 mémorisation), puis duel, puis résultat.
  const playStep = faces ? 2 : 1
  const phase = view.step === 0 ? 'intro' : faces && view.step === 1 ? 'memo' : view.step === playStep ? 'play' : 'result'
  const images = data.faces ?? []

  if (phase === 'intro' || (phase !== 'memo' && !duel)) {
    return (
      <div className={`${wrap} justify-center`}>
        {faces ? (
          // Grille de visages : pas de vies ici, seulement l'annonce de la mémorisation.
          <div className="tv-fade-in flex flex-col items-center gap-8 text-center">
            <h1 className="gold-text font-display text-8xl font-black leading-tight">Grille de visages</h1>
            <div className="gold-rule w-[40vw]" />
            <p className="font-elegant text-6xl italic text-cream">Mémorisez la grille !</p>
          </div>
        ) : (
          <>
            <h1 className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream">{TITLES[variant]}</h1>
            {variant === 'calcul' ? (
              <p className="tv-fade-in max-w-full text-center font-elegant text-5xl italic leading-tight text-gold-light [text-wrap:balance]">
                BO{2 * max - 1} : la première équipe à {max} bonne{max > 1 ? 's' : ''} réponse{max > 1 ? 's' : ''} gagne
              </p>
            ) : null}
            <Teams states={states} teams={teams} max={data.teamLives ?? max} turnId={null} race={variant === 'calcul'} />
          </>
        )}
      </div>
    )
  }

  if (phase === 'memo') {
    const deadline = stepStartedAt != null && data.seconds ? stepStartedAt + data.seconds * 1000 : null
    return <Memo wrap={wrap} deadline={deadline} images={images} />
  }

  const winner = duel?.winnerTeamId ? teams.find((t) => t.id === duel.winnerTeamId) : undefined
  const last = duel?.last
  const lastTeam = last ? teams.find((t) => t.id === last.teamId) : undefined
  const cited = new Map((duel?.cited ?? []).map((c) => [c.index, c]))
  // Le visage qui vient d'être trouvé est mis en valeur dans la grille (le dernier cité).
  const citedOrder = duel?.cited ?? []
  const freshIndex = last?.ok && citedOrder.length > 0 ? citedOrder[citedOrder.length - 1].index : null
  const colorOf = (teamId?: string) => (teamId ? teams.find((t) => t.id === teamId)?.color : undefined)
  const citedTiles: Tile[] = Array.from({ length: data.count ?? 0 }, (_, i) => {
    const c = cited.get(i)
    return c ? { image: c.image, name: c.name, shown: true, fresh: i === freshIndex, dot: colorOf(c.teamId) } : { image: '', shown: false }
  })
  // Duel fini : toute la grille, points de couleur sur les visages trouvés, cadre rouge sur les autres.
  const missedFaces = new Map((duel?.missed ?? []).map((m) => [m.index, m]))
  const revealedTiles: Tile[] = Array.from({ length: data.count ?? images.length }, (_, i) => {
    const c = cited.get(i)
    if (c) return { image: c.image, name: c.name, shown: true, dot: colorOf(c.teamId) }
    const f = images[i]
    const m = missedFaces.get(i)
    // Cadre « manqué » seulement après un vrai duel (l'aperçu de l'atelier n'a aucun jugement).
    if (f?.name || m) return { image: m?.image ?? f.image, name: m?.name ?? f.name, shown: true, missed: (duel?.n ?? 0) > 0 }
    return { image: '', shown: false }
  })
  const turnTeam = duel?.turnTeamId && round?.status === 'open' ? teams.find((t) => t.id === duel.turnTeamId) : undefined
  const lastBlock = <LastLine last={last} team={lastTeam} big={!faces} n={duel?.n ?? 0} turn={turnTeam} />

  const race = variant === 'calcul'
  const log = duel?.log ?? []

  if (phase === 'result' || round?.status === 'closed') {
    const atResult = phase === 'result'
    if (race) {
      return (
        <div className={wrap}>
          {winner ? (
            <p className="tv-fade-in flex shrink-0 items-center justify-center gap-6 text-center text-7xl font-bold leading-tight text-cream">
              <FinderIcon player={round?.winner?.player} size="12vh" />
              <span>L&apos;équipe <TeamName team={winner} /> remporte le duel !</span>
            </p>
          ) : (
            <p className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream/80">Pas de gagnant</p>
          )}
          <Teams states={states} teams={teams} max={data.teamLives ?? max} turnId={null} race />
          <div className="min-h-0 flex-1" />
          <RaceLog log={log} teams={teams} />
        </div>
      )
    }
    // Visages : la grille complète avec noms, trouvés (point de couleur) et manqués (cadre rouge).
    const fullTiles: Tile[] | null = faces ? revealedTiles : null
    return (
      <div className={wrap}>
        {winner ? (
          <p className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream">L&apos;équipe <TeamName team={winner} /> remporte le duel !</p>
        ) : (
          <p className="tv-fade-in shrink-0 text-center text-7xl font-bold leading-tight text-cream/80">Pas de gagnant</p>
        )}
        <Teams states={states} teams={teams} max={data.teamLives ?? max} turnId={null} compact={faces} />
        {!atResult && last ? lastBlock : null}
        {fullTiles ? <FacesGrid tiles={fullTiles} /> : null}
        {!faces ? <SpellLog log={log} teams={teams} /> : null}
      </div>
    )
  }

  // Course en cours : le calcul en grand, sans résultat ; la plus rapide marque un point.
  if (race) {
    const current = duel?.current
    return (
      <div className={wrap}>
        <Teams states={states} teams={teams} max={data.teamLives ?? max} turnId={null} race />
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center">
          {last ? (
            <p key={`last-${duel?.n}`} className="tv-fade-in flex items-center gap-4 text-4xl text-cream/80">
              {lastTeam ? <><FinderIcon player={last.player} size="9vh" /><span><TeamName team={lastTeam} /> a trouvé !</span></> : <span className="font-elegant italic">Personne n&apos;a trouvé…</span>}
            </p>
          ) : (
            <p className="text-4xl tracking-[0.4em] text-gold-light">{duel?.phones ? 'RÉPONDEZ SUR VOS TÉLÉPHONES' : 'LE PLUS RAPIDE GAGNE'}</p>
          )}
          {current ? (
            <p key={`calc-${duel?.n}`} className="tv-fade-in gold-text font-display text-[9rem] font-black leading-none tabular-nums">
              {current} = ?
            </p>
          ) : duel?.exhausted ? (
            <p className="text-6xl font-bold leading-tight text-cream">Égalité ! Calcul décisif…</p>
          ) : null}
        </div>
        <RaceLog log={log} teams={teams} />
      </div>
    )
  }

  // Duel en cours.
  return (
    <div className={wrap}>
      <Teams states={states} teams={teams} max={data.teamLives ?? max} turnId={duel?.turnTeamId ?? null} compact={faces} />
      <div className={`flex shrink-0 flex-col items-center justify-center gap-1 text-center ${faces ? 'h-20' : 'h-[20vh]'}`}>
        {duel?.timer ? (
          <div key={`timer-${duel.timer}`} className="tv-fade-in flex items-center gap-6">
            {turnTeam ? <span className="text-4xl"><TeamName team={turnTeam} /></span> : null}
            <Countdown deadline={duel.timer} className={`gold-text font-display font-black tabular-nums ${faces ? 'text-7xl' : 'text-8xl'}`} />
          </div>
        ) : (
          lastBlock
        )}
        {duel?.exhausted ? <p className="text-4xl font-bold leading-tight text-cream/80">Plus d&apos;items</p> : null}
      </div>
      {faces ? <FacesGrid tiles={citedTiles} /> : <SpellLog log={log} teams={teams} />}
    </div>
  )
}
