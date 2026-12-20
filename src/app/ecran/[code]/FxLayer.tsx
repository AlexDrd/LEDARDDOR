'use client'

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { playAmbiance, playCaseSound, stopCaseSound, useAmbiancePictures } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { AwkwardFace, awkwardCrowd, awkwardSpot, type Edge } from '@/components/AwkwardFace'
import { FX_FRESH_MS, wheelDefaultSound, wheelSoundSlot } from '@/lib/ambiance'
import { DEFAULT_WHEEL, type WheelConfig } from '@/lib/wheel'

const HORN_MS = 4000
const WRONG_MS = 2100
/** Comme l'animation `awkward-crowd` de globals.css. */
const CROWD_MS = 2000

/** Vrai pendant `ms` à l'arrivée d'un effet récent ; un effet ancien (télé rechargée) ne rejoue pas. */
function useOnce(at: number, ms: number): boolean {
  const [on, setOn] = useState(() => serverTime() - at < FX_FRESH_MS)
  useEffect(() => {
    if (!on) return
    const id = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(id)
  }, [on, ms])
  return on
}

/** Effets d'ambiance par-dessus le jeu : rappel à l'ordre de l'animateur, singe gêné sur une mauvaise réponse. */
export function FxLayer({ fx, teams, wheelConfig = DEFAULT_WHEEL, itemId, step }: {
  fx: PublicSnapshot['fx']
  teams: TeamView[]
  /** Réglages de la roue (absents : la roue d'origine). */
  wheelConfig?: WheelConfig
  /** Élément à l'écran : en changer coupe le son de case rejoué. */
  itemId?: string
  step?: number
}) {
  const wrong = fx?.wrong
  const color = teams.find((t) => t.id === wrong?.teamId)?.color
  const horn = fx?.horn
  const replay = fx?.replay
  const effect = wheelConfig.cases.find((c) => c.id === replay?.case)?.effect
  return (
    <>
      {wrong ? (
        <Later key={`w${wrong.n}`} at={wrong.at} scene={`${itemId}:${step}`}>
          {wrong.everywhere
            ? <AwkwardCrowd n={wrong.n} at={wrong.at} text={wrong.text} color={color} />
            : <AwkwardMonkey n={wrong.n} at={wrong.at} text={wrong.text} color={color} random={wrong.random} />}
        </Later>
      ) : null}
      {replay ? <ReplayedSound key={`r${replay.n}`} itemId={itemId} at={replay.at} caseId={replay.case} fallback={effect ? wheelDefaultSound(effect) : null} /> : null}
      {horn ? <Horn key={`h${horn.n}`} at={horn.at} /> : null}
    </>
  )
}

/** Attend l'heure d'un effet prévu un peu plus tard ; abandonné si l'écran (`scene`) a changé entre-temps. */
function Later({ at, scene, children }: { at: number; scene: string; children: ReactNode }) {
  const [due, setDue] = useState(() => at <= serverTime())
  const [first] = useState(scene)
  const gone = !due && scene !== first
  useEffect(() => {
    if (due || gone) return
    const id = setTimeout(() => setDue(true), at - serverTime())
    return () => clearTimeout(id)
  }, [due, gone, at])
  return due ? children : null
}

/** Le son d'une case de la roue, joué depuis la télécommande (sans case : coupe celui en cours) ; rien à l'écran. */
function ReplayedSound({ itemId, at, caseId, fallback }: { itemId?: string; at: number; caseId: string; fallback: 'perdu' | null }) {
  useEffect(() => {
    if (serverTime() - at >= FX_FRESH_MS) return
    const id = setTimeout(() => playCaseSound(wheelSoundSlot(caseId), fallback), 0)
    return () => clearTimeout(id)
  }, [at, caseId, fallback])
  // Question suivante (ou télé quittée) : il s'éteint, sans repartir.
  useEffect(() => stopCaseSound, [itemId])
  return null
}

function Horn({ at }: { at: number }) {
  const on = useOnce(at, HORN_MS)
  useEffect(() => {
    if (!on) return
    const id = setTimeout(() => playAmbiance('rappel'), 0)
    return () => clearTimeout(id)
  }, [on])
  if (!on) return null
  return (
    <div role="alert" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="horn-banner flex flex-col items-center gap-[2vh] rounded-[3rem] border-4 border-gold bg-velvet px-[6vw] py-[5vh] text-center shadow-[0_0_80px_rgba(241,201,91,0.5)]">
        <span aria-hidden className="horn-boat text-[22vh] leading-none">🚢</span>
        <p className="gold-text font-display text-[11vh] font-black leading-none">Votre attention !</p>
        <p className="font-elegant text-[4.5vh] italic text-cream">Tout le monde regarde la télé, ça continue…</p>
      </div>
    </div>
  )
}

/** Des singes choqués sur toute la télé, avec la mauvaise réponse au milieu (rien si elle soufflerait la bonne). */
function AwkwardCrowd({ n, at, text, color = '#C9A24B' }: { n: number; at: number; text: string; color?: string }) {
  const on = useOnce(at, CROWD_MS)
  const pictures = useAmbiancePictures()
  const image = pictures.choc ?? pictures.singe
  if (!on) return null
  return (
    <div className="awkward-crowd pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {awkwardCrowd(n).map((h, i) => (
        <span key={i} className="absolute" style={{ left: `${h.x}%`, top: `${h.y}%`, transform: `translate(-50%, -50%) rotate(${h.tilt}deg)` }}>
          <span className="awkward-pop block" style={{ animationDelay: `${h.delay}ms` }}>
            <AwkwardFace variant={h.variant} image={image} size={`${h.size}vh`} />
          </span>
        </span>
      ))}
      {text ? (
        <p
          className="absolute left-1/2 top-1/2 w-max max-w-[70vw] -translate-x-1/2 -translate-y-1/2 break-words rounded-3xl border-4 bg-black/85 px-[2.5vw] py-[2vh] text-center font-elegant text-[8vh] font-bold italic leading-tight text-cream"
          style={{ borderColor: color }}
        >
          « {text} »
        </p>
      ) : null}
    </div>
  )
}

const OFFSCREEN: Record<Edge, CSSProperties> = {
  left: { '--dx': '-100vw', '--dy': '0' } as CSSProperties,
  right: { '--dx': '100vw', '--dy': '0' } as CSSProperties,
  top: { '--dx': '0', '--dy': '-100vh' } as CSSProperties,
  bottom: { '--dx': '0', '--dy': '100vh' } as CSSProperties,
}

/** Un seul singe, n'importe où sur l'écran (2 s, il peut passer devant la question). À chaque fois une autre variante. */
function AwkwardMonkey({ n, at, text, color = '#C9A24B', random }: { n: number; at: number; text: string; color?: string; random?: boolean }) {
  const on = useOnce(at, WRONG_MS)
  const pictures = useAmbiancePictures()
  const image = pictures.choc ?? pictures.singe
  if (!on) return null
  const { variant, x, y, from } = awkwardSpot(n, at, random)
  return (
    <div className="pointer-events-none fixed inset-x-[3.5vw] inset-y-[4vh] z-30">
      {/* Décalé de sa propre taille dans la même proportion : il touche les bords sans jamais en sortir. */}
      <div className="absolute w-max max-w-[40vw]" style={{ left: `${x}%`, top: `${y}%`, transform: `translate(${-x}%, ${-y}%)` }}>
        <div className={`awkward-dash flex items-center gap-[1vw] ${variant.side === 'left' ? '' : 'flex-row-reverse'}`} style={OFFSCREEN[from]}>
          <AwkwardFace variant={variant} image={image} size="17vh" />
          <p
            className="min-w-0 break-words rounded-2xl border-2 bg-black/80 px-[1.2vw] py-[1vh] font-elegant text-[3.4vh] font-bold italic leading-tight text-cream"
            style={{ borderColor: color }}
          >
            « {text} »
          </p>
        </div>
      </div>
    </div>
  )
}
