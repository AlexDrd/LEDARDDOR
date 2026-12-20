'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { classifyError, HttpError } from '../status'
import type { PlayerSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { gameTopic } from '@/lib/topics'
import { useGameChannel } from '@/client/useGameChannel'
import { AvatarIcon } from '@/components/AvatarIcon'
import { SpeedAnswerInput } from '@/components/SpeedAnswerInput'
import { TeamBadge } from '@/components/TeamBadge'
import { PLAYER_ANSWER, PLAYER_REVIEW } from '@/formats/player-ui'
import { playerMode, roundWinnerId } from '@/client/player-mode'
import { Brand } from '@/components/theme/Brand'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { TrophyScene } from '@/components/TrophyScene'
import { TeamName } from '@/components/TeamName'
import { announcement } from '@/formats/intros'
import { preloadAmbiance } from '@/client/ambiance'
import { useOffered } from '@/client/avatars'
import { isFree } from '@/lib/avatars'
import { DEFAULT_WHEEL, canCallWheel } from '@/lib/wheel'
import { REACTION_SLOTS, ambianceOn, wheelDiskSlot } from '@/lib/ambiance'
import { AvatarPicker } from './avatar-picker'
import { JingleRecorder } from './jingle-recorder'
import { ReactionBar } from './reaction-bar'
import { HeldBonuses } from './held-bonus'
import { SpinsLeft, WheelCall, WheelText } from './wheel-call'
import { WheelLauncher } from './wheel-launcher'

/** Clé du jeton joueur ; `seat` isole un joueur simulé (simulateur de l'animateur) dans le même navigateur. */
const storageKey = (code: string, seat?: string) => `ledarddor:player:${code}${seat ? `:${seat}` : ''}`

async function fetchPublic(code: string): Promise<PublicSnapshot> {
  const res = await fetch(`/api/games/${code}`, { cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

async function fetchMe(code: string, token: string): Promise<PlayerSnapshot> {
  const res = await fetch(`/api/games/${code}/me`, { headers: { 'x-player-token': token }, cache: 'no-store' })
  if (!res.ok) throw new HttpError(res.status)
  return res.json()
}

export const shell = 'velvet-stage flex min-h-dvh flex-col items-center gap-6 px-6 py-5 text-cream'

const TEAM_ANSWER_ERRORS: Record<string, string> = {
  too_late: 'Temps écoulé !',
  closed: 'Manche terminée.',
  not_your_turn: 'Ce n\u2019est pas le tour de ton équipe.',
}

/** Envoie la réponse d'équipe ; rejette avec un message français si elle n'est pas enregistrée ('recorded' et 'won' = succès). */
async function sendTeamAnswer(code: string, token: string, text: string): Promise<void> {
  let result: string
  try {
    const res = await fetch(`/api/games/${code}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, text }),
    })
    if (!res.ok) throw new Error('answer')
    result = ((await res.json()) as { result: string }).result
  } catch {
    throw new Error('Envoi impossible, réessaie.')
  }
  const message = TEAM_ANSWER_ERRORS[result]
  if (message) throw new Error(message)
}

function Title() {
  return (
    <div className="flex items-center gap-3">
      <MonkeyHead className="h-10" />
      <p className="gold-text whitespace-nowrap font-display text-[clamp(1.1rem,6.2vw,1.5rem)] font-black tracking-[0.15em]">LE DARD D&apos;OR</p>
    </div>
  )
}

type PlayState =
  | { status: 'checking' }
  | { status: 'missing' }
  | { status: 'unreachable' }
  /** `removed` : supprimé par l'animateur pendant que la page était ouverte. */
  | { status: 'ready'; token: string | null; removed?: boolean }

const takenIn = (s: PublicSnapshot): string[] =>
  [...(s.unassignedAvatars ?? []), ...s.teams.flatMap((t) => t.avatars ?? [])].filter((a) => a !== null)

function forgetToken(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {}
}

/** `pseudo`, `avatar` : ceux de la dernière soirée, déjà choisis. `seat` (simulateur) : jeton isolé et adhésion automatique. */
export function Play({ code, seat, pseudo, avatar }: { code: string; seat?: string; pseudo?: string; avatar?: string }) {
  const key = storageKey(code, seat)
  const [state, setState] = useState<PlayState>({ status: 'checking' })
  const [attempt, setAttempt] = useState(0)
  const [gameKey, setGameKey] = useState(0)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await fetchPublic(code)
      } catch (e) {
        if (alive) setState({ status: classifyError(e) === 'gone' ? 'missing' : 'unreachable' })
        return
      }
      let token: string | null = null
      try {
        token = localStorage.getItem(key)
      } catch {}
      if (token) {
        try {
          await fetchMe(code, token)
        } catch (e) {
          // Panne passagère : on garde le jeton, Game réessaiera.
          if (classifyError(e) === 'gone') {
            token = null
            forgetToken(key)
          }
        }
      }
      if (alive) setState({ status: 'ready', token })
    })()
    return () => {
      alive = false
    }
  }, [code, key, attempt])

  if (state.status === 'checking') {
    return <main className={shell}><Title /><p className="text-lg text-cream/70">Chargement…</p></main>
  }
  if (state.status === 'unreachable') {
    return (
      <main className={shell}>
        <Title />
        <p className="text-2xl font-semibold">Connexion difficile…</p>
        <button
          type="button"
          onClick={() => {
            setState({ status: 'checking' })
            setAttempt((n) => n + 1)
          }}
          className="gold-button rounded-full px-8 py-4 text-lg font-bold uppercase tracking-[0.12em]"
        >
          Réessayer
        </button>
      </main>
    )
  }
  if (state.status === 'missing') {
    return (
      <main className={shell}>
        <Title />
        <p className="text-2xl font-semibold">Partie introuvable</p>
        <Link href="/jouer" className="gold-button rounded-full px-8 py-4 text-lg font-bold uppercase tracking-[0.12em]">Saisir un autre code</Link>
      </main>
    )
  }
  return (
    <Game
      key={`${state.token ?? 'anon'}-${gameKey}`}
      code={code}
      storeKey={key}
      simulated={!!seat}
      pseudo={pseudo}
      avatar={avatar}
      token={state.token}
      onJoined={(token) => setState({ status: 'ready', token })}
      removed={!!state.removed}
      onGone={() => setState({ status: 'ready', token: null, removed: true })}
      onRetry={() => setGameKey((n) => n + 1)}
    />
  )
}

export function JoinForm({ code, storeKey, pseudo, avatar, taken, autoJoin, onDone, onTrial }: {
  code: string
  storeKey: string
  pseudo?: string
  avatar?: string
  /** Emojis déjà pris par les autres invités. */
  taken: string[]
  autoJoin: boolean
  onDone: (token: string) => void
  /** Essai depuis l'Atelier : le choix est rendu ici, rien n'est envoyé. */
  onTrial?: (nickname: string, avatar: string) => void
}) {
  const offered = useOffered()
  const [picked, setPicked] = useState(avatar ?? null)
  // Celui de la dernière soirée, ou celui qu'on visait, peut être pris ou retiré entre-temps.
  const mine = picked && offered.includes(picked) && isFree(picked, taken, offered) ? picked : null
  const [nickname, setNickname] = useState(pseudo ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function join(e?: React.FormEvent) {
    e?.preventDefault()
    if (!nickname.trim()) {
      setError('Choisis un pseudo')
      return
    }
    if (!mine && !autoJoin) {
      setError(picked && taken.includes(picked) ? 'Ton emoji est déjà pris, choisis-en un autre.' : 'Choisis ton emoji')
      return
    }
    if (onTrial) {
      if (mine) onTrial(nickname.trim(), mine)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/games/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: nickname.trim(), avatar: mine ?? undefined, remember: !autoJoin }),
      })
      if (res.status === 409) {
        setError('La partie a déjà commencé : impossible de la rejoindre.')
        return
      }
      if (res.status === 400) {
        setError(((await res.json()) as { error?: string }).error ?? 'Impossible de rejoindre, réessaie.')
        return
      }
      if (!res.ok) throw new Error('join')
      const data = (await res.json()) as { token: string }
      try {
        localStorage.setItem(storeKey, data.token)
      } catch {}
      onDone(data.token)
    } catch {
      setError('Impossible de rejoindre, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  // Simulateur : le joueur simulé entre tout seul, une seule fois.
  const autoTried = useRef(false)
  useEffect(() => {
    if (!autoJoin || autoTried.current) return
    const id = requestAnimationFrame(() => {
      autoTried.current = true
      void join()
    })
    return () => cancelAnimationFrame(id)
  })

  return (
    <form onSubmit={join} className="flex w-full max-w-sm flex-col gap-4">
      <label htmlFor="nickname" className="text-center text-sm tracking-[0.3em] text-gold-light">VOTRE NOM DE SCÈNE</label>
      <input
        id="nickname"
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        maxLength={20}
        autoComplete="off"
        className="-mt-2 w-full rounded-2xl border-2 border-gold/70 bg-black/25 px-5 py-4 text-center font-elegant text-2xl italic text-cream placeholder:text-cream/40 focus:border-gold-light focus:outline-none"
      />
      <p className="text-center text-sm tracking-[0.3em] text-gold-light">VOTRE EMOJI</p>
      <p className="-mt-3 text-center text-sm text-cream/75">Il s&apos;affiche sur la télé quand tu trouves.</p>
      <AvatarPicker value={mine} offered={offered} taken={taken} onPick={(id) => { setPicked(id); setError(null) }} />
      {/* Toujours sous le pouce, même au milieu de la grille. */}
      <div className="sticky bottom-0 -mx-2 flex flex-col gap-2 bg-gradient-to-t from-velvet via-velvet/95 to-transparent px-2 pb-3 pt-5">
        {error ? <p role="alert" className="rounded-xl bg-black/85 px-3 py-2 text-center font-bold text-red-300">{error}</p> : null}
        <button type="submit" disabled={busy} className="gold-button flex min-h-14 items-center justify-center gap-3 rounded-full px-5 py-2 text-xl font-bold uppercase tracking-[0.12em] disabled:opacity-50">
          <AvatarIcon id={mine} size="2.25rem" /> Rejoindre
        </button>
      </div>
    </form>
  )
}

/** Haut de l'écran d'arrivée. `light` : pas de 3D (simulateur : une scène WebGL par téléphone simulé serait trop lourde). */
export function Invitation({ code, light }: { code: string; light: boolean }) {
  return (
    <>
      <div className="mt-6 flex flex-col items-center gap-4">
        {light ? <MonkeyHead className="h-20" /> : <TrophyScene className="h-44 w-52" />}
        <Brand size="md" tagline="Vous êtes convié à la cérémonie" />
      </div>
      <p className="text-sm tracking-[0.3em] text-cream/60">SOIRÉE {code}</p>
    </>
  )
}

/** Inscrit, pas encore placé dans une équipe. */
export function Welcome({ nickname, avatar }: { nickname: string; avatar?: string }) {
  return (
    <div className="my-auto flex flex-col items-center gap-5 text-center">
      <p className="text-sm tracking-[0.3em] text-gold-light">BIENVENUE</p>
      <AvatarIcon id={avatar} size="8rem" />
      <p className="gold-text font-display text-5xl font-black">{nickname}</p>
      <div className="gold-rule w-48" />
      <p className="font-elegant text-2xl italic text-cream/90">L&apos;animateur va vous placer dans une équipe…</p>
      <p className="animate-pulse text-3xl" aria-hidden>✦</p>
    </div>
  )
}

function Game({ code, storeKey, simulated, pseudo, avatar, token, removed, onJoined, onGone, onRetry }: {
  code: string
  storeKey: string
  simulated: boolean
  pseudo?: string
  avatar?: string
  token: string | null
  removed: boolean
  onJoined: (token: string) => void
  onGone: () => void
  onRetry: () => void
}) {
  const [failed, setFailed] = useState(false)
  const fetchSnapshot = useCallback(async (): Promise<PublicSnapshot> => {
    try {
      const s = await (token ? fetchMe(code, token) : fetchPublic(code))
      setFailed(false)
      return s
    } catch (e) {
      if (token && e instanceof HttpError && e.status === 404) {
        // Joueur ou partie disparu : retour au formulaire.
        forgetToken(storeKey)
        onGone()
      } else {
        setFailed(true)
      }
      throw e
    }
  }, [code, storeKey, token, onGone])
  const snapshot = useGameChannel<PublicSnapshot>({ topic: gameTopic(code), fetchSnapshot, shouldRetry: (e) => classifyError(e) !== 'gone' })
  // Visage du dilemme (lancer ou ranger la roue) et réactions chargés d'avance.
  useEffect(() => { if (token) void preloadAmbiance(['dilemme', 'coupable', ...REACTION_SLOTS]) }, [token])
  // Petites images des cases, pour la roue en vignette (les grandes, bien plus lourdes, ne viennent que si elles servent).
  const wheelCases = token && snapshot ? (snapshot.wheelConfig ?? DEFAULT_WHEEL).cases.map((c) => c.id).join(',') : ''
  useEffect(() => { if (wheelCases) void preloadAmbiance(wheelCases.split(',').map(wheelDiskSlot)) }, [wheelCases])
  // Partie suivante lancée par l'animateur : même jeton (le joueur y est déjà, dans son équipe), on y passe.
  const nextCode = snapshot?.nextCode ?? null
  const router = useRouter()
  useEffect(() => {
    if (!nextCode) return
    try {
      if (token) localStorage.setItem(storeKey.replace(`:${code}`, `:${nextCode}`), token)
    } catch {}
    router.replace(`/jouer/${nextCode}${window.location.search}`)
  }, [nextCode, token, storeKey, code, router])

  if (!snapshot) {
    if (failed) {
      return (
        <main className={shell}>
          <Title />
          <p className="text-2xl font-semibold">Connexion difficile…</p>
          <button
            type="button"
            onClick={onRetry}
            className="gold-button rounded-full px-8 py-4 text-lg font-bold uppercase tracking-[0.12em]"
          >
            Réessayer
          </button>
        </main>
      )
    }
    return <main className={shell}><Title /><p className="text-lg text-cream/70">Chargement…</p></main>
  }

  const me = token && 'me' in snapshot ? (snapshot as PlayerSnapshot).me : null

  if (snapshot.closed) {
    return (
      <main className={shell}>
        <Title />
        <div className="my-auto flex flex-col items-center gap-5 text-center">
          <p className="font-elegant text-3xl italic">La soirée est fermée.</p>
          <p className="text-lg text-cream/80">Merci d&apos;être venu !</p>
        </div>
      </main>
    )
  }

  if (!token || !me) {
    return (
      <main className={shell}>
        <Invitation code={code} light={simulated} />
        {snapshot.phase === 'lobby'
          ? (
            <>
              {removed ? <p role="status" className="max-w-sm text-center text-lg text-gold-light">L&apos;animateur vous a retiré de la partie. Vous pouvez vous réinscrire.</p> : null}
              {/* Invité simulé supprimé : il ne rentre pas aussitôt tout seul. */}
              <JoinForm code={code} storeKey={storeKey} pseudo={pseudo} avatar={avatar} taken={takenIn(snapshot)} autoJoin={simulated && !!pseudo && !removed} onDone={onJoined} />
            </>
          )
          : <p className="text-center text-xl">{removed ? 'L’animateur vous a retiré de la partie. Merci d’être venu !' : 'La partie a déjà commencé : impossible de la rejoindre.'}</p>}
      </main>
    )
  }

  if (!me.teamId) {
    return (
      <main className={shell}>
        <Title />
        <Welcome nickname={me.nickname} avatar={me.avatar} />
      </main>
    )
  }
  const myTeamId = me.teamId

  const team = snapshot.teams.find((t) => t.id === me.teamId)
  const cur = snapshot.current
  const round = cur?.kind === 'question' ? cur.round : null
  const TeamAnswer = (round?.team || round?.turn) && cur?.view ? PLAYER_ANSWER[cur.view.format] : undefined
  const TeamReview = round?.team && round.status === 'closed' && cur?.view ? PLAYER_REVIEW[cur.view.format] : undefined
  // Roue invocable sur l'annonce d'un jeu ; bloquée par l'animateur, on le dit à la place du bouton.
  const wheelConfig = snapshot.wheelConfig ?? DEFAULT_WHEEL
  const wheelUsed = snapshot.wheelSpins[myTeamId] ?? 0
  const spinsLeft = (teamId: string) => Math.max(0, wheelConfig.spins - (snapshot.wheelSpins[teamId] ?? 0))
  const callable = canCallWheel({
    phase: snapshot.phase, wheel: snapshot.wheel, ready: !!snapshot.wheelReady, locked: false, used: wheelUsed, spins: wheelConfig.spins,
    current: cur,
  })
  // Cri d'équipe : au salon, puis entre deux jeux pour le refaire (jamais pendant une question).
  const cries = ambianceOn(snapshot.ambiance, 'jingles')
  const jingle = <JingleRecorder code={code} token={token} jingle={snapshot.jingles?.[myTeamId]} />
  const mode = playerMode(round, !!TeamAnswer)
  const winner = round?.status === 'closed' ? snapshot.teams.find((t) => t.id === roundWinnerId(round)) : undefined

  return (
    <main className={shell}>
      <Title />
      {team ? (
        <div className="flex max-w-full items-center justify-center gap-2.5 px-0.5">
          <span className="min-w-0"><TeamBadge name={team.name} color={team.color} detail={me.nickname} avatar={me.avatar} /></span>
          {snapshot.phase === 'playing' ? <SpinsLeft left={spinsLeft(myTeamId)} config={wheelConfig} /> : null}
        </div>
      ) : null}
      {/* La roue à l'écran montre déjà la case : les bonus gardés reviennent une fois qu'elle est rangée. */}
      {snapshot.phase === 'playing' && !snapshot.wheel ? (
        <HeldBonuses held={(snapshot.held ?? []).filter((h) => h.teamId === myTeamId)} lives={round?.duel?.teams.find((t) => t.teamId === myTeamId)?.lives} />
      ) : null}
      {snapshot.wheel?.show ? (
        wheelConfig.texts.showPhone ? <p className="text-balance text-center text-2xl font-bold"><WheelText config={wheelConfig} text={wheelConfig.texts.showPhone} /></p> : null
      ) : snapshot.phase === 'playing' && snapshot.wheel ? (
        <WheelLauncher key={snapshot.wheel.spin} code={code} token={token} wheel={snapshot.wheel} config={wheelConfig} waitsFor={(snapshot as PlayerSnapshot).wheelWaitsFor} locked={!!snapshot.wheelLocked} myTeamId={myTeamId} teams={snapshot.teams} />
      ) : null}
      {TeamAnswer && cur?.view && round && round.status === 'open' ? (
        <div className="w-full max-w-sm">
          <TeamAnswer
            key={cur.itemId + ':' + cur.step}
            view={cur.view}
            round={round}
            myTeamAnswer={(snapshot as PlayerSnapshot).myTeamAnswer ?? null}
            code={code}
            myTeamId={myTeamId}
            teams={snapshot.teams}
            onAnswer={(text) => sendTeamAnswer(code, token, text)}
          />
        </div>
      ) : mode === 'speed' ? (
        // Le champ de rapidité seulement pour une manche de rapidité ; une manche d'équipe sans PLAYER_ANSWER -> « Regardez l'écran ».
        <div className="w-full max-w-sm">
          <SpeedAnswerInput code={code} token={token} calc={round?.duel?.current ? { n: round.duel.n, q: round.duel.current } : undefined} />
        </div>
      ) : snapshot.phase === 'playing' && snapshot.wheel ? null /* La roue seule : l'annonce du jeu suivant revient une fois qu'elle est rangée. */ : TeamReview && cur?.view ? (
        <div className="w-full max-w-sm">
          <TeamReview view={cur.view} myTeamAnswer={(snapshot as PlayerSnapshot).myTeamAnswer ?? null} />
        </div>
      ) : winner ? (
        <p className="flex flex-col items-center gap-3 text-center text-3xl font-bold leading-snug">
          <AvatarIcon id={round?.winner?.player?.avatar} size="6rem" />
          <span>L&apos;équipe <TeamName team={winner} /> {round?.duel ? 'remporte le duel' : 'a trouvé'}</span>
        </p>
      ) : cur?.programme?.shown.length ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-sm tracking-[0.3em] text-gold-light">AU PROGRAMME</p>
          <p className="gold-text font-display text-4xl font-black">{cur.programme.shown.at(-1)!.title}</p>
        </div>
      ) : cur?.kind === 'intro' && cur.intro ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="gold-text font-display text-4xl font-black">{announcement(cur.intro, cur.step).title}</p>
          <p className="text-balance font-elegant text-xl italic text-cream/80">«&nbsp;{announcement(cur.intro, cur.step).tagline}&nbsp;»</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-3xl font-bold">Regardez l&apos;écran 👀</p>
        </div>
      )}
      {snapshot.phase === 'lobby' && cries ? jingle : null}
      {snapshot.phase === 'playing' && cries && cur && cur.kind !== 'question' && !snapshot.wheel ? (
        <details className="w-full max-w-sm text-center">
          <summary className="cursor-pointer py-2 text-base font-bold text-gold-light">📣 {snapshot.jingles?.[myTeamId] ? 'Changer votre cri d’équipe' : 'Enregistrer un cri d’équipe'}</summary>
          <div className="mt-2">{jingle}</div>
        </details>
      ) : null}
      {snapshot.reactionsOpen ? <ReactionBar code={code} token={token} /> : null}
      {callable ? (
        <div className="mt-auto flex w-full justify-center pb-4">
          <WheelCall code={code} token={token} config={wheelConfig} used={wheelUsed} locked={!!snapshot.wheelLocked}
            others={snapshot.teams.filter((t) => t.id !== myTeamId).map((t) => ({ team: t, left: spinsLeft(t.id) }))} />
        </div>
      ) : null}
    </main>
  )
}
