'use client'

import { useEffect, useState } from 'react'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { playAmbiance, useAmbiancePictures } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { AwkwardFace, awkwardVariant } from '@/components/AwkwardFace'
import { FX_FRESH_MS } from '@/lib/ambiance'

const HORN_MS = 4000
const WRONG_MS = 2100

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
export function FxLayer({ fx, teams }: { fx: PublicSnapshot['fx']; teams: TeamView[] }) {
  const wrong = fx?.wrong
  const horn = fx?.horn
  return (
    <>
      {wrong ? <AwkwardMonkey key={`w${wrong.n}`} n={wrong.n} at={wrong.at} text={wrong.text} color={teams.find((t) => t.id === wrong.teamId)?.color} /> : null}
      {horn ? <Horn key={`h${horn.n}`} at={horn.at} /> : null}
    </>
  )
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

/** Petit et sur un bord : il ne cache jamais la question. À chaque fois une autre variante. */
function AwkwardMonkey({ n, at, text, color = '#C9A24B' }: { n: number; at: number; text: string; color?: string }) {
  const on = useOnce(at, WRONG_MS)
  const pictures = useAmbiancePictures()
  const image = pictures.choc ?? pictures.singe
  if (!on) return null
  const v = awkwardVariant(n)
  const left = v.side === 'left'
  const place = v.hanging ? 'awkward-drop top-0 items-start' : `${left ? 'awkward-peek-left' : 'awkward-peek'} bottom-[4vh] items-center`
  return (
    <div className={`pointer-events-none fixed z-30 flex max-w-[40vw] gap-[1vw] ${place} ${left ? 'left-[3.5vw]' : 'right-[3.5vw] flex-row-reverse'}`}>
      <AwkwardFace variant={v} image={image} size="17vh" />
      <p
        className={`min-w-0 break-words rounded-2xl border-2 bg-black/80 px-[1.2vw] py-[1vh] font-elegant text-[3.4vh] font-bold italic leading-tight text-cream ${v.hanging ? 'mt-[4vh]' : ''}`}
        style={{ borderColor: color }}
      >
        « {text} »
      </p>
    </div>
  )
}
