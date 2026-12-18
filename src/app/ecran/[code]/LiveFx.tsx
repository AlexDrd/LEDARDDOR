'use client'

import { useEffect, useRef, useState } from 'react'
import type { PublicSnapshot } from '@/engine/snapshot'
import { jingleUrl, playJingle, preloadJingle, startElevator, useAmbiancePictures } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { justFound, seenOf, waitingSince } from '@/client/live-fx'
import { getSupabaseBrowser } from '@/client/supabase-browser'
import { ELEVATOR_WAIT_MS, REACTIONS, ambianceOn, elevatorVolume, type ReactionSlot } from '@/lib/ambiance'
import { textOn } from '@/lib/team-colors'
import { fxTopic } from '@/lib/topics'

/** Durée de vol d'une réaction (voir globals.css) et nombre affiché au plus en même temps. */
const FLIGHT_MS = 4200
const MAX_FLYING = 40
/** Cri interrompu (question suivante, coupé par l'animateur) : le son et le bandeau s'effacent lentement. */
const CRY_FADE_MS = 1500

interface Flying { id: number; slot: ReactionSlot; nickname: string; teamId: string; x: number; y: number; drift: number; tilt: number }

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

  // Diffusion publique, donc non fiable : on n'en tire qu'une réaction connue et un pseudo court, purement décoratifs.
  useEffect(() => {
    const supabase = getSupabaseBrowser()
    let id = 0
    const channel = supabase
      .channel(fxTopic(code))
      .on('broadcast', { event: 'answer' }, () => setLastAnswerAt(serverTime()))
      .on('broadcast', { event: 'reaction' }, ({ payload }: { payload: unknown }) => {
        const p = (payload ?? {}) as { reaction?: unknown; nickname?: unknown; teamId?: unknown }
        const slot = REACTIONS.find((r) => r.slot === p.reaction)?.slot
        if (!slot || !openRef.current) return
        const item: Flying = {
          id: ++id, slot,
          nickname: typeof p.nickname === 'string' ? p.nickname.slice(0, 20) : '',
          teamId: typeof p.teamId === 'string' ? p.teamId : '',
          x: 6 + Math.random() * 82, y: 14 + Math.random() * 48, drift: Math.random() * 16 - 8, tilt: Math.random() * 50 - 25,
        }
        setFlying((all) => (all.length >= MAX_FLYING ? all : [...all, item]))
        setTimeout(() => setFlying((all) => all.filter((f) => f.id !== item.id)), FLIGHT_MS)
      })
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [code])

  const since = waitingSince(snapshot)
  useElevator(since === null ? null : Math.max(since, lastAnswerAt), elevatorVolume(snapshot.ambiance))

  return (
    <>
      <Reactions flying={flying} teams={snapshot.teams} />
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

export function Reactions({ flying, teams }: { flying: Flying[]; teams: PublicSnapshot['teams'] }) {
  const pictures = useAmbiancePictures()
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {flying.map((f) => {
        const picture = pictures[f.slot]
        const emoji = REACTIONS.find((r) => r.slot === f.slot)?.emoji
        if (!picture && !emoji) return null
        const color = teams.find((t) => t.id === f.teamId)?.color ?? '#C9A24B'
        // La tomate est lancée et s'écrase sur l'écran ; les autres montent comme des ballons.
        const thrown = f.slot === 'reaction-tomate'
        const style = { left: `${f.x}vw`, '--y': `${f.y}vh`, '--drift': `${f.drift}vw`, '--tilt': `${f.tilt}deg` } as React.CSSProperties
        return (
          <div key={f.id} style={style} className={`absolute top-0 flex flex-col items-center gap-[0.6vh] ${thrown ? 'react-throw' : 'react-float'}`}>
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture} alt="" className="h-[15vh] w-auto max-w-[18vw] object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]" />
            ) : (
              <span className="text-[12vh] leading-none drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]">{emoji}</span>
            )}
            <span className="max-w-[14vw] truncate rounded-full px-[0.8vw] py-[0.3vh] text-[2.2vh] font-bold leading-tight" style={{ backgroundColor: color, color: textOn(color) }}>{f.nickname}</span>
          </div>
        )
      })}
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
  useEffect(() => {
    if (!call || !url) return
    return playJingle(url, CRY_FADE_MS / 1000)
  }, [call, url])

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
