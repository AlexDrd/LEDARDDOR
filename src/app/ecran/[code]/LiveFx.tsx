'use client'

import { useEffect, useRef, useState } from 'react'
import type { PublicSnapshot } from '@/engine/snapshot'
import { jingleUrl, playJingle, preloadJingle, startElevator, useAmbiancePictures } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { crowdNeeded, crowdOn, justFound, parseReaction, seenOf, waitingSince, type Vote } from '@/client/live-fx'
import { getSupabaseBrowser } from '@/client/supabase-browser'
import { ELEVATOR_WAIT_MS, REACTIONS, ambianceOn, elevatorVolume, type ReactionSlot } from '@/lib/ambiance'
import { reactionMove } from '@/lib/reaction-moves'
import { textOn } from '@/lib/team-colors'
import { fxTopic } from '@/lib/topics'

/** Durée de vol d'une réaction (voir `.rx-…` dans globals.css) et nombre affiché au plus en même temps. */
const FLIGHT_MS = 4200
const MAX_FLYING = 24
/** Durée du gros emoji (voir globals.css). */
const CROWD_MS = 2500
/** Cri interrompu (question suivante, coupé par l'animateur) : le son et le bandeau s'effacent lentement. */
const CRY_FADE_MS = 1500

interface Flying { id: number; slot: ReactionSlot; x: number; y: number; drift: number; tilt: number; dir: 1 | -1; side: number; high: number }
interface Crowd { id: number; slot: ReactionSlot; count: number; left: boolean }

/**
 * Effets en direct de la soirée, par-dessus la télé : réactions des joueurs, cri de l'équipe qui trouve,
 * musique d'ascenseur quand personne ne répond. Absent de l'aperçu de l'atelier (il n'y a pas de partie).
 */
export function LiveFx({ code, snapshot }: { code: string; snapshot: PublicSnapshot }) {
  const [flying, setFlying] = useState<Flying[]>([])
  const [lastAnswerAt, setLastAnswerAt] = useState(0)
  const open = !!snapshot.reactionsOpen
  const openRef = useRef(open)
  useEffect(() => { openRef.current = open }, [open])
  const [crowd, setCrowd] = useState<Crowd | null>(null)
  const needed = useRef(3)
  const players = snapshot.teams.reduce((n, t) => n + t.players, 0)
  useEffect(() => { needed.current = crowdNeeded(players) }, [players])

  // Diffusion publique, donc non fiable : on n'en tire que des réactions connues, purement décoratives et anonymes.
  useEffect(() => {
    const supabase = getSupabaseBrowser()
    let id = 0
    let votes: Vote[] = []
    let big: Crowd | null = null
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (ms: number, run: () => void) => {
      const t = setTimeout(() => { timers.delete(t); run() }, ms)
      timers.add(t)
    }
    const fly = (slot: ReactionSlot) => {
      const item: Flying = { id: ++id, slot, x: 8 + Math.random() * 78, y: 14 + Math.random() * 48, drift: Math.random() * 12 - 6, tilt: Math.random() * 50 - 25, dir: Math.random() < 0.5 ? 1 : -1, side: Math.floor(Math.random() * 4), high: 1 + Math.random() * 89 }
      setFlying((all) => (all.length >= MAX_FLYING ? all : [...all, item]))
      later(FLIGHT_MS, () => setFlying((all) => all.filter((f) => f.id !== item.id)))
    }
    const channel = supabase
      .channel(fxTopic(code))
      .on('broadcast', { event: 'answer' }, () => setLastAnswerAt(serverTime()))
      .on('broadcast', { event: 'reaction' }, ({ payload }: { payload: unknown }) => {
        const p = parseReaction(payload)
        if (!p || !openRef.current) return
        const now = Date.now()
        for (const { slot, n } of p.taps) {
          for (let k = 0; k < n; k++) later(k * 90, () => fly(slot))
          votes = [...votes.filter((v) => now - v.at < 10_000 && !(v.who === p.who && v.slot === slot)), { who: p.who, slot, at: now }].slice(-200)
          const count = crowdOn(votes, slot, now)
          if (big?.slot === slot) {
            // D'autres s'y mettent pendant qu'il est affiché : le compteur monte.
            if (count > big.count) setCrowd(big = { ...big, count })
          } else if (!big && count >= needed.current) {
            const shown: Crowd = { id: ++id, slot, count, left: id % 2 === 0 }
            setCrowd(big = shown)
            later(CROWD_MS, () => {
              // Le suivant demande de nouveaux appuis : jamais deux fois de suite pour les mêmes.
              votes = votes.filter((v) => v.slot !== shown.slot)
              big = null
              setCrowd(null)
            })
          }
        }
      })
      .subscribe()
    return () => { timers.forEach(clearTimeout); void supabase.removeChannel(channel) }
  }, [code])

  const since = waitingSince(snapshot)
  useElevator(since === null ? null : Math.max(since, lastAnswerAt), elevatorVolume(snapshot.ambiance))

  return (
    <>
      <Reactions flying={flying} crowd={crowd} />
      <TeamCry snapshot={snapshot} />
    </>
  )
}

/** Musique d'attente 20 s après `since` (heure serveur) ; elle s'arrête en douceur dès que quelque chose bouge. */
function useElevator(since: number | null, volume: number) {
  const level = useRef(volume)
  const playing = useRef<ReturnType<typeof startElevator> | null>(null)
  // Réglé depuis la télécommande, même pendant qu'elle joue.
  useEffect(() => {
    level.current = volume
    playing.current?.setLevel(volume)
  }, [volume])
  useEffect(() => {
    if (since === null) return
    const id = setTimeout(() => { playing.current = startElevator(level.current) }, Math.max(0, since + ELEVATOR_WAIT_MS - serverTime()))
    return () => {
      clearTimeout(id)
      playing.current?.stop()
      playing.current = null
    }
  }, [since])
}

/** Bord d'où sort une réaction (`side`) : bas, gauche, haut, droite ; tournée pour avoir les pieds contre lui. `--h` : sa hauteur. */
function edgeOf({ side, x, high }: Pick<Flying, 'side' | 'x' | 'high'>) {
  const [ax, ay] = [`${x}vw`, `${high}vh`]
  // Tournée d'un quart, sa largeur à l'écran devient sa hauteur : les 50 % recentrent.
  return [
    { '--in-x': ax, '--in-y': 'calc(100vh - var(--h))', '--out-x': ax, '--out-y': '104vh', '--r': '0deg' },
    { '--in-x': 'calc(var(--h) / 2 - 50%)', '--in-y': ay, '--out-x': 'calc(var(--h) * -0.8 - 50%)', '--out-y': ay, '--r': '90deg' },
    { '--in-x': ax, '--in-y': '0vh', '--out-x': ax, '--out-y': 'calc(var(--h) * -1.3)', '--r': '180deg' },
    { '--in-x': 'calc(100vw - var(--h) / 2 - 50%)', '--in-y': ay, '--out-x': 'calc(100vw + var(--h) * 0.8 - 50%)', '--out-y': ay, '--r': '-90deg' },
  ][side]
}

export function Reactions({ flying, crowd = null }: { flying: Flying[]; crowd?: Crowd | null }) {
  const pictures = useAmbiancePictures()
  const emojiOf = (slot: ReactionSlot) => REACTIONS.find((r) => r.slot === slot)?.emoji
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {flying.map((f) => {
        const picture = pictures[f.slot]
        const emoji = emojiOf(f.slot)
        if (!picture && !emoji) return null
        const move = reactionMove(f.slot, !!picture)
        const [from, to] = f.dir === 1 ? ['-16vw', '104vw'] : ['104vw', '-16vw']
        const style = {
          '--x': `${f.x}vw`, '--y': `${f.y}vh`, '--drift': `${f.drift}vw`, '--tilt': `${f.tilt}deg`, '--from': from, '--to': to,
          '--turn': `${f.dir * 900}deg`, '--reach': `${f.dir * 62}vw`, '--lean': `${f.dir * 40}deg`,
          '--high': `${f.high}vh`, '--nod': `${f.dir * 18}deg`,
          '--peek-in': f.dir === 1 ? '-5%' : 'calc(100vw - 95%)', '--peek-out': f.dir === 1 ? '-125%' : 'calc(100vw + 25%)',
          ...edgeOf(f),
        } as React.CSSProperties
        return (
          <div key={f.id} style={style} className={`rx rx-${move.id}`}>
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt="" className="h-[var(--h)] w-auto max-w-[7vw] object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" />
            ) : (
              <span className="text-[calc(var(--h)*0.85)] leading-none drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]">{emoji}</span>
            )}
          </div>
        )
      })}
      {crowd ? (
        // Plusieurs personnes d'accord : en gros, dans un coin du bas, sans cacher le milieu de l'écran.
        <div key={crowd.id} className={`react-crowd absolute bottom-[5vh] flex items-end ${crowd.left ? 'left-[3vw]' : 'right-[3vw]'}`}>
          {pictures[crowd.slot] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pictures[crowd.slot]} alt="" className="h-[15vh] w-auto max-w-[14vw] object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.7)]" />
          ) : (
            <span className="text-[13vh] leading-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.7)]">{emojiOf(crowd.slot)}</span>
          )}
          <span key={crowd.count} className="react-pop -ml-[2vw] rounded-full border-[0.4vh] border-gold bg-velvet px-[1vw] py-[0.3vh] text-[3.2vh] font-black leading-none text-gold-light">×{crowd.count}</span>
        </div>
      ) : null}
    </div>
  )
}

/** Joue le cri de l'équipe au moment où elle trouve ; il s'éteint en fondu si l'animateur le coupe ou passe à la suite. */
function TeamCry({ snapshot }: { snapshot: PublicSnapshot }) {
  const now = seenOf(snapshot)
  const [seen, setSeen] = useState(now)
  const [call, setCall] = useState<{ teamId: string; n: number } | null>(null)
  if (seen.key !== now.key || seen.open !== now.open || seen.winner !== now.winner) {
    setSeen(now)
    if (justFound(seen, now)) setCall((c) => ({ teamId: now.winner!, n: (c?.n ?? 0) + 1 }))
    else if (seen.key !== now.key) setCall(null)
  }

  // Cris chargés d'avance : ils partent sans attendre le réseau.
  const urls = Object.values(snapshot.jingles ?? {}).map(jingleUrl).join(' ')
  useEffect(() => { for (const u of urls.split(' ')) if (u) void preloadJingle(u) }, [urls])

  const jingle = call ? snapshot.jingles?.[call.teamId] : undefined
  const url = jingle && !jingle.muted && ambianceOn(snapshot.ambiance, 'jingles') ? jingleUrl(jingle) : null
  // Coupé : la victoire est oubliée, remettre les cris ne rejoue pas celui-ci.
  if (call && !url) setCall(null)
  const cry = useRef<ReturnType<typeof playJingle> | null>(null)
  useEffect(() => {
    if (!call || !url) return
    const playing = playJingle(url, CRY_FADE_MS / 1000)
    cry.current = playing
    return playing.stop
  }, [call, url])
  // Volume de cette équipe, suivi même pendant que son cri passe (après l'effet du dessus : il vaut aussi pour son départ).
  const level = jingle?.volume ?? 100
  useEffect(() => { cry.current?.setLevel(level) }, [level, call, url])

  // Le bandeau reste monté le temps de son fondu.
  const showing = url ? call : null
  const [kept, setKept] = useState(showing)
  if (showing && showing !== kept) setKept(showing)
  const leaving = !showing && kept !== null
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setKept(null), CRY_FADE_MS)
    return () => clearTimeout(id)
  }, [leaving])
  const shown = showing ?? kept
  const team = shown ? snapshot.teams.find((t) => t.id === shown.teamId) : undefined
  if (!shown || !team) return null
  return (
    <div key={shown.n} className="pointer-events-none fixed inset-0 z-30 transition-opacity ease-out" style={{ opacity: leaving ? 0 : 1, transitionDuration: `${CRY_FADE_MS}ms` }}>
      <p className="cry-banner absolute bottom-[3vh] left-1/2 whitespace-nowrap rounded-full border-4 border-gold px-[2vw] py-[1vh] font-display text-[4vh] font-black shadow-[0_8px_30px_rgba(0,0,0,0.6)]" style={{ backgroundColor: team.color, color: textOn(team.color) }}>
        📣 {team.name}
      </p>
    </div>
  )
}
