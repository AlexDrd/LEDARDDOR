'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { JokerWheel } from '@/components/JokerWheel'
import { DrapeauxCover } from '@/formats/drapeaux/ScreenView'
import { RacisteCover } from '@/formats/raciste/ScreenView'
import { classifyError, HttpError } from '@/app/jouer/status'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { soundBlocked, subscribeSound, unlockAudio } from '@/client/audio'
import { AvatarIcon } from '@/components/AvatarIcon'
import { avatarSrc } from '@/lib/avatars'
import { mediaUrl } from '@/client/media'
import { TeamName } from '@/components/TeamName'
import { PERFECT_BONUS } from '@/formats/types'
import { preloadAmbiance, setMasterVolume } from '@/client/ambiance'
import { soundVolume } from '@/lib/ambiance'
import { fitTvViewport, keepAwake } from '@/client/presentation'
import { useGameChannel } from '@/client/useGameChannel'
import { useTick } from '@/client/useTick'
import { QrJoin } from '@/components/QrJoin'
import { Scoreboard, rankTeams } from '@/components/Scoreboard'
import { FORMAT_UI } from '@/formats/ui'
import { gameTopic } from '@/lib/topics'
import { Brand } from '@/components/theme/Brand'
import { TrophyScene } from '@/components/TrophyScene'
import { Stage } from '@/components/theme/Stage'
import { textOn } from '@/lib/team-colors'
import { Confetti } from './Confetti'
import { GoldDust } from './GoldDust'
import { FxLayer } from './FxLayer'
import { LiveFx } from './LiveFx'
import { ScoresIntermission } from './ScoresIntermission'
import { CurtainSweep, GameIntro } from '@/components/GameIntro'
import { Programme } from '@/components/Programme'

// Une télé ne défile pas : la page est figée à la taille de la fenêtre.
const shell = 'flex h-dvh w-full flex-col items-center justify-center gap-6 overflow-hidden px-[4.5%] py-6 text-cream'

/** Durée de l'écran d'accueil (statuette et paillettes) avant le salon. */
const WELCOME_MS = 8000

async function fetchPublic(code: string): Promise<PublicSnapshot> {
  const res = await fetch(`/api/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

/**
 * `autoLaunch` : pas d'écran d'accueil (écran diffusé sur une Chromecast, ou page /tv déjà validée).
 * `onCodeChange` : appelé quand l'écran suit la partie suivante ; fourni, l'adresse de la page n'est pas changée (page /tv).
 */
export function Screen({ code, autoLaunch = false, onCodeChange }: { code: string; autoLaunch?: boolean; onCodeChange?: (code: string) => void }) {
  const [launched, setLaunched] = useState(autoLaunch)
  // Partie suivante lancée depuis la télécommande : la télé y passe sans recharger (ni redemander le clic de lancement).
  const [current, setCurrent] = useState(code)
  const follow = useCallback((next: string) => {
    if (onCodeChange) onCodeChange(next)
    else window.history.replaceState(null, '', `/ecran/${next}${window.location.search}`)
    setCurrent(next)
  }, [onCodeChange])
  // Lancé sans clic : on tente quand même d'activer le son (une Chromecast l'autorise en général) ;
  // sinon le premier clic ou la première touche, n'importe où et n'importe quand, l'active.
  useEffect(() => {
    if (launched) unlockAudio()
    const unlock = () => { unlockAudio() }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [launched])
  // L'écran d'accueil passe tout seul au salon (un clic l'abrège).
  useEffect(() => {
    if (launched) return
    const id = setTimeout(() => setLaunched(true), WELCOME_MS)
    return () => clearTimeout(id)
  }, [launched])

  // Sur un téléphone (écran dupliqué sur la télé) : page dessinée comme sur une télé puis réduite pour tenir.
  // Jamais le plein écran de Chrome : il remet la page à la taille du téléphone (tout paraît zoomé) ;
  // pour masquer la barre d'adresse, l'appli « Écran télé » (/tv installée) s'ouvre en plein écran.
  useEffect(() => fitTvViewport(), [])
  // Soirée lancée : l'écran ne s'éteint plus.
  useEffect(() => (launched ? keepAwake() : undefined), [launched])

  function launch() {
    // Le clic débloque l'audio (contexte créé puis repris).
    unlockAudio()
    setLaunched(true)
  }

  if (!launched) {
    return (
      <button type="button" onClick={launch} className="w-full cursor-pointer">
        <Stage as="div" className={shell}>
          <GoldDust />
          <TrophyScene sparkles={false} className="relative h-[46vh] w-[60vh]" />
          <div className="relative"><Brand size="tv" tagline="« Le quiz le plus prestigieux de la soirée »" /></div>
        </Stage>
      </button>
    )
  }
  return <Game key={current} code={current} onNext={follow} />
}

function Game({ code, onNext }: { code: string; onNext: (next: string) => void }) {
  const [failed, setFailed] = useState<null | 'gone' | 'retry'>(null)
  const fetchSnapshot = useCallback(async () => {
    try {
      const s = await fetchPublic(code)
      setFailed(null)
      return s
    } catch (e) {
      setFailed(classifyError(e))
      throw e
    }
  }, [code])
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot, shouldRetry: (e) => classifyError(e) !== 'gone' })
  const round = snapshot?.current?.kind === 'question' ? snapshot.current.round : null
  useTick(code, round?.status === 'open' ? (round.turn?.deadline ?? round.team?.revealAt ?? null) : null)
  const nextCode = snapshot?.nextCode ?? null
  useEffect(() => {
    if (nextCode) onNext(nextCode)
  }, [nextCode, onNext])

  if (!snapshot && failed === 'gone') {
    return (
      <Stage className={shell}>
        <Brand size="tv" />
        <p className="text-5xl">Partie introuvable</p>
      </Stage>
    )
  }
  if (!snapshot) {
    return (
      <Stage className={shell}>
        <Brand size="tv" />
        <p className="text-5xl text-cream/80">{failed === 'retry' ? 'Connexion difficile…' : 'Chargement…'}</p>
      </Stage>
    )
  }

  return (
    <>
      <TvScene snapshot={snapshot} />
      <LiveFx code={code} snapshot={snapshot} />
    </>
  )
}

/** Ce que montre la télé pour un instantané (partagé avec l'aperçu de l'atelier, qui rejoue une question sans partie). */
export function TvScene({ snapshot }: { snapshot: PublicSnapshot }) {
  // Sons et image de l'organisateur chargés d'avance : ils partent sans attendre le réseau.
  useEffect(() => { void preloadAmbiance() }, [])
  // Les emojis des joueurs aussi : un GIF s'anime dès la bonne réponse.
  const faces = [...(snapshot.unassignedAvatars ?? []), ...snapshot.teams.flatMap((t) => t.avatars ?? [])].flatMap((a) => (a ? (avatarSrc(a) ?? []) : [])).join(' ')
  useEffect(() => { for (const src of faces.split(' ')) if (src) new Image().src = src }, [faces])
  // Images des prochaines questions téléchargées pendant la question en cours : « Suivant » les affiche sans attente.
  const upcoming = (snapshot.upcoming ?? []).join(' ')
  useEffect(() => { for (const k of upcoming.split(' ')) if (k) new Image().src = mediaUrl(k) }, [upcoming])
  const volume = soundVolume(snapshot.ambiance)
  useEffect(() => setMasterVolume(volume), [volume])
  const wheel = useLinger(snapshot.phase === 'playing' || snapshot.wheel?.show ? (snapshot.wheel ?? null) : null, 600)
  return (
    <Stage className={shell}>
      {snapshot.phase === 'lobby' ? <Lobby snapshot={snapshot} /> : null}
      {snapshot.phase === 'playing' ? <Playing snapshot={snapshot} /> : null}
      {snapshot.phase === 'ended' ? (snapshot.closed ? <Closed /> : <Ended teams={snapshot.teams} />) : null}
      {wheel.shown ? (
        // Pas de <Stage> ici : sa classe `relative` l'emporterait sur `fixed`.
        <div className={`velvet-stage fixed inset-0 z-20 ${wheel.leaving ? 'pointer-events-none' : 'tv-fade-in'}`}>
          <JokerWheel key={wheel.shown.spin} wheel={wheel.shown} teams={snapshot.teams} config={snapshot.wheelConfig} leaving={wheel.leaving} locked={!!snapshot.wheelLocked} replay={snapshot.fx?.replay} />
        </div>
      ) : null}
      {snapshot.overlay === 'scores' && snapshot.phase !== 'ended' ? (
        // Même allure que le classement final, la statuette en grand à gauche.
        // Le cadre `fixed` est à part : la classe `relative` de <Stage> l'emporterait, et l'écran ne serait pas plein.
        <div className="tv-fade-in fixed inset-0 z-10">
          <Stage as="div" className="flex h-full w-full items-center justify-center gap-[2vw] px-[4.5%] py-6">
            <GoldDust />
            <div className="relative flex h-full w-[40%] shrink-0 items-center justify-center">
              <TrophyScene sparkles={false} className="relative h-[88vh] w-full" />
            </div>
            <div className="flex min-w-0 flex-1 justify-center">
              <Scoreboard title="Classement" teams={snapshot.teams} spins={snapshot.wheelSpins} wheel={snapshot.wheelConfig} />
            </div>
          </Stage>
        </div>
      ) : null}
      <PerfectBanner snapshot={snapshot} />
      <FxLayer fx={snapshot.fx} teams={snapshot.teams} wheelConfig={snapshot.wheelConfig} itemId={snapshot.current?.itemId} step={snapshot.current?.step} />
    </Stage>
  )
}

/** Sans faute : annoncé au dernier écran de la question (rien ne se dévoile avant la fin d'un classement). */
function PerfectBanner({ snapshot }: { snapshot: PublicSnapshot }) {
  const cur = snapshot.current
  const ids = cur?.round?.team?.perfect ?? []
  const teams = ids.flatMap((id) => snapshot.teams.find((t) => t.id === id) ?? [])
  if (!cur || teams.length === 0 || cur.step !== cur.steps - 1 || snapshot.overlay || snapshot.wheel) return null
  return (
    <div className="tv-fade-in pointer-events-none fixed inset-x-0 bottom-[1.5vh] z-20 flex justify-center" style={{ animationDelay: '1.2s' }}>
      <p className="flex flex-wrap items-center justify-center gap-[1vw] rounded-full border-4 border-gold bg-black/90 px-[3vw] py-[1.4vh] text-[4.5vh] font-bold text-cream shadow-[0_0_50px_rgba(241,201,91,0.45)]">
        <span className="gold-text font-display font-black">✨ Sans faute !</span>
        {teams.map((t) => <TeamName key={t.id} team={t} />)}
        <span className="text-gold-light">+{PERFECT_BONUS} point bonus</span>
      </p>
    </div>
  )
}

/** Garde la dernière valeur `ms` millisecondes après sa disparition (le temps d'une animation de sortie). */
function useLinger<T>(value: T | null, ms: number): { shown: T | null; leaving: boolean } {
  const [kept, setKept] = useState<T | null>(value)
  if (value !== null && value !== kept) setKept(value)
  const leaving = value === null && kept !== null
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setKept(null), ms)
    return () => clearTimeout(id)
  }, [leaving, ms])
  return { shown: value ?? kept, leaving }
}

/** Lignes de noms visibles par équipe : les noms restent à 48 px, la liste s'adapte à la hauteur. */
function useNameRows(): number {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => {
    const onResize = () => setH(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  // 640 px = marges + QR + « Les nommés » + en-tête de carte ; 60 px par nom. 864 px -> 3 lignes, 1080 px -> 7.
  return Math.max(3, Math.floor((h - 640) / 60))
}

/** Liste de pseudos à 48 px ; au-delà de la capacité, « +N ». */
function NameList({ names, avatars, capacity, cols, muted }: { names: string[]; avatars?: (string | null)[]; capacity: number; cols: 1 | 2; muted?: boolean }) {
  const extra = names.length > capacity ? names.length - (capacity - 1) : 0
  const shown = extra ? names.slice(0, capacity - 1) : names
  return (
    <ul className={`grid gap-x-6 gap-y-1 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {shown.map((n, i) => (
        <li key={`${n}-${i}`} className={`tv-fade-in flex min-w-0 items-center gap-3 font-elegant text-5xl italic leading-tight ${muted ? 'text-cream/60' : 'text-cream'}`}>
          <AvatarIcon id={avatars?.[i]} size="3.25rem" />
          <span className="min-w-0 truncate pr-2">{n}</span>
        </li>
      ))}
      {extra ? <li className="text-5xl leading-none text-gold">+{extra}</li> : null}
    </ul>
  )
}

function TeamColumn({ teams, rows, jingles }: { teams: TeamView[]; rows: number; jingles: PublicSnapshot['jingles'] }) {
  // Deux équipes empilées se partagent la hauteur (une ligne de titre en plus par carte).
  const perCard = teams.length > 1 ? Math.max(2, Math.floor((rows - 1) / 2)) : rows
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {teams.map((t) => (
        <div
          key={t.id}
          className="flex min-h-0 flex-col gap-3 overflow-hidden rounded-3xl border-2 border-gold/70 bg-black/25 p-6"
          style={{ boxShadow: `inset 0 12px 0 ${t.color}` }}
        >
          <p className="mt-2 flex items-center justify-between gap-4 leading-none">
            <span className="truncate font-display text-5xl font-black text-cream">{t.name}</span>
            {jingles?.[t.id] ? <span role="img" aria-label="Cri d'équipe enregistré" className="tv-fade-in ml-auto shrink-0 text-4xl leading-none">📣</span> : null}
            <span
              className="flex h-14 min-w-14 shrink-0 items-center justify-center rounded-full px-3 font-display text-3xl font-black shadow-[0_0_0_3px_#C9A24B]"
              style={{ backgroundColor: t.color, color: textOn(t.color) }}
            >
              {t.players}
            </span>
          </p>
          <NameList names={t.nicknames} avatars={t.avatars} capacity={perCard} cols={1} />
        </div>
      ))}
    </div>
  )
}

/** Discret, au salon seulement : le navigateur attend un clic pour autoriser les sons de la soirée. */
function SoundHint() {
  const blocked = useSyncExternalStore(subscribeSound, soundBlocked, () => false)
  if (!blocked) return null
  return <p className="fixed bottom-3 right-[4%] text-xl text-cream/60">🔇 Un clic sur l&apos;écran active le son</p>
}

function Lobby({ snapshot }: { snapshot: PublicSnapshot }) {
  // Rendu uniquement après le clic de lancement (donc côté navigateur).
  const origin = window.location.origin
  const url = `${origin}/jouer/${snapshot.code}`
  const rows = useNameRows()
  const half = Math.ceil(snapshot.teams.length / 2)
  const left = snapshot.teams.slice(0, half)
  const right = snapshot.teams.slice(half)
  const connected = snapshot.unassigned.length + snapshot.teams.reduce((n, t) => n + t.players, 0)
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-6">
      <SoundHint />
      <div className="flex items-center gap-14">
        <QrJoin url={url} size={280} />
        <div className="flex flex-col items-center gap-2">
          <p className="font-display text-4xl font-black tracking-[0.2em] gold-text">LE DARD D&apos;OR</p>
          <div className="gold-rule w-full" />
          <p className="text-2xl tracking-[0.35em] text-gold-light">CODE DE LA SOIRÉE</p>
          <p className="gold-text font-display text-[8.5rem] font-black leading-none tracking-[0.15em]">{snapshot.code}</p>
          <p className="text-3xl text-cream/80">{origin.replace(/^https?:\/\//, '')}/jouer</p>
        </div>
        {/* Un seul QR code à l'écran (les invités scanneraient l'autre) : l'animateur prend la main depuis
            son téléphone par « Animer une soirée » sur l'accueil, puis « Prendre le contrôle ». */}
      </div>
      <p className="font-display text-3xl font-black tracking-[0.3em] gold-text">LES NOMMÉS</p>
      <div className="flex w-full min-h-0 flex-1 justify-center gap-6">
        <TeamColumn teams={left} rows={rows} jingles={snapshot.jingles} />
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-3xl border-4 border-dashed border-gold/40 p-6">
          <p className="flex items-baseline justify-between gap-4 leading-none">
            <span className="font-display text-4xl font-black text-cream/80">SANS ÉQUIPE</span>
            <span className="shrink-0 font-display text-4xl font-black text-cream/80">{snapshot.unassigned.length}</span>
          </p>
          <p className="font-elegant text-3xl italic text-gold-light">{connected} invité{connected > 1 ? 's' : ''} arrivé{connected > 1 ? 's' : ''}</p>
          <NameList names={snapshot.unassigned} avatars={snapshot.unassignedAvatars} capacity={Math.max(2, (rows - 1) * 2)} cols={2} muted />
        </div>
        <TeamColumn teams={right} rows={rows} jingles={snapshot.jingles} />
      </div>
    </div>
  )
}

function Playing({ snapshot }: { snapshot: PublicSnapshot }) {
  const cur = snapshot.current
  if (!cur) return null
  if (cur.programme) return <div key={cur.itemId} className="tv-fade-in flex min-h-0 w-full flex-1"><Programme programme={cur.programme} /></div>
  if (cur.kind === 'title') {
    return <div key={cur.itemId} className="tv-fade-in flex flex-col items-center gap-8">
        <h1 className="gold-text text-center font-display text-9xl font-black leading-tight">{cur.label}</h1>
        <div className="gold-rule w-[60vw]" />
      </div>
  }
  if (cur.kind === 'intro' && cur.intro?.board && cur.intro.format === 'raciste') return <RacisteCover key={cur.itemId} board={cur.intro.board} />
  if (cur.kind === 'intro' && cur.intro?.board) return <DrapeauxCover key={cur.itemId} board={cur.intro.board} />
  if (cur.kind === 'intro' && cur.intro) {
    return (
      <div key={cur.itemId} className="flex w-full justify-center">
        <CurtainSweep />
        <div className="curtain-content"><GameIntro format={cur.intro.format} variant={cur.intro.variant} surprise={cur.intro.surprise} step={cur.step} /></div>
      </div>
    )
  }
  if (cur.kind === 'scores') return <ScoresIntermission key={cur.itemId} teams={snapshot.teams} spins={snapshot.wheelSpins} wheel={snapshot.wheelConfig} />
  if (cur.view) {
    const ui = FORMAT_UI[cur.view.format]
    if (!ui) return null // format inconnu de ce client (version plus ancienne)
    const { ScreenView } = ui
    return <ScreenView view={cur.view} round={cur.round} teams={snapshot.teams} stepStartedAt={cur.stepStartedAt} />
  }
  return null
}

function winningTeams(teams: TeamView[]): TeamView[] {
  const top = Math.max(...teams.map((t) => t.score))
  return teams.filter((t) => t.score === top)
}

/** Partie fermée par l'animateur : rideau baissé, pas de cérémonie. */
function Closed() {
  return (
    <div className="tv-fade-in flex w-full flex-col items-center justify-center gap-10">
      <Brand size="tv" />
      <p className="font-elegant text-5xl italic text-cream/90">La soirée est fermée. Merci d&apos;être venus !</p>
    </div>
  )
}

function Ended({ teams }: { teams: TeamView[] }) {
  const [award, setAward] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setAward(true), 8000)
    return () => clearTimeout(id)
  }, [])

  if (!award) {
    return (
      <div className="tv-fade-in flex w-full justify-center">
        <GoldDust />
        <Scoreboard teams={rankTeams(teams)} title="Classement final" />
      </div>
    )
  }
  const winners = winningTeams(teams)
  return (
    <div className="tv-fade-in flex w-full flex-col items-center gap-10">
      <GoldDust />
      <Confetti />
      <div className="flex items-center gap-16">
        <TrophyScene sparkles={false} className="h-[62vh] w-[56vh] shrink-0" />
        <div className="flex flex-col items-center gap-6 text-center">
          <p className="font-elegant text-3xl italic text-gold-light">~ Dardus Aureus · Anno MMXXVI ~</p>
          <p className="text-3xl tracking-[0.35em] text-gold-light">
            {winners.length > 1 ? 'LE DARD D\u2019OR EST PARTAGÉ ENTRE' : 'LE DARD D\u2019OR EST DÉCERNÉ À'}
          </p>
          {winners.map((t) => (
            <div key={t.id} className="flex flex-col items-center gap-4">
              <p className="gold-text font-display text-9xl font-black leading-none">{t.name}</p>
              <span aria-hidden className="h-3 w-40 rounded-full shadow-[0_0_0_2px_#C9A24B]" style={{ backgroundColor: t.color }} />
              <p className="max-w-4xl font-elegant text-5xl italic text-cream">{t.nicknames.join(' · ')}</p>
            </div>
          ))}
          <div className="gold-rule w-2/3" />
          <p className="text-3xl text-cream/70">{winners[0]?.score ?? 0} point{(winners[0]?.score ?? 0) > 1 ? 's' : ''}</p>
        </div>
      </div>
    </div>
  )
}
