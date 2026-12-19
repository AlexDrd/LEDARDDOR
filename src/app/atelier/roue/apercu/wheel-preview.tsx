'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { playCaseSound, preloadAmbiance } from '@/client/ambiance'
import { serverTime } from '@/client/clock'
import { WHEEL_PREVIEW_KEY, parseWheelPreview, readLocal } from '@/client/wheel-draft'
import { JokerWheel, type WheelView } from '@/components/JokerWheel'
import { WheelCall } from '@/app/jouer/[code]/wheel-call'
import { WheelLauncher } from '@/app/jouer/[code]/wheel-launcher'
import type { TeamView } from '@/engine/snapshot'
import { wheelDefaultSound, wheelSoundSlot } from '@/lib/ambiance'
import { pickSegment, wheelSegments, wheelSpinMs } from '@/lib/wheel'

const TEAMS: TeamView[] = [
  { id: 'a', name: 'Les Bleus', color: '#2456C2', score: 3, players: 2, nicknames: ['Léo', 'Tonton Gégé'] },
  { id: 'b', name: 'Les Rouges', color: '#C2273D', score: 5, players: 1, nicknames: ['Mamie Turbo'] },
]
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

/** La vraie roue, nourrie par l'éditeur ouvert à côté ; rien n'est envoyé ni enregistré. */
export function WheelPreview() {
  const raw = useSyncExternalStore(subscribe, () => readLocal(WHEEL_PREVIEW_KEY), () => null)
  // Une saisie en cours peut être incomplète (nom vide…) : on garde la dernière version valable.
  const parsed = useMemo(() => parseWheelPreview(raw), [raw])
  const [state, setState] = useState(parsed)
  if (parsed && parsed !== state) setState(parsed)
  const configKey = JSON.stringify(state?.config)
  const [run, setRun] = useState<{ wheel: WheelView; config: string } | null>(null)
  const media = state?.media

  useEffect(() => { if (media !== undefined) void preloadAmbiance() }, [media])

  const seen = useRef<number | null>(null)
  useEffect(() => {
    // Un essai demandé avant l'ouverture du cadre n'est pas rejoué.
    seen.current = parseWheelPreview(readLocal(WHEEL_PREVIEW_KEY))?.run?.n ?? 0
    return subscribe(() => {
      const next = parseWheelPreview(readLocal(WHEEL_PREVIEW_KEY))
      if (!next?.run || next.run.n === seen.current) return
      seen.current = next.run.n
      const segments = wheelSegments(next.config)
      const wanted = next.run.case ? segments.findIndex((s) => s.case === next.run?.case) : -1
      setRun({
        config: JSON.stringify(next.config),
        wheel: {
          spin: next.run.n, teamId: 'a', pool: segments.map((_, i) => i), by: 'Tonton Gégé', startedAt: serverTime(),
          segment: wanted >= 0 ? wanted : pickSegment(Math.random, segments.length),
        },
      })
    })
  }, [])

  // « Rejouer le son » : seulement une fois la roue arrêtée, et sur la télé (les téléphones restent muets).
  const replay = state?.replay ?? 0
  const heard = useRef(replay)
  useEffect(() => {
    if (heard.current === replay) return
    heard.current = replay
    if (!run || !state || state.view !== 'tv' || run.config !== configKey || run.wheel.segment === null || serverTime() < run.wheel.startedAt! + wheelSpinMs(state.config)) return
    const seg = wheelSegments(state.config)[run.wheel.segment]
    playCaseSound(wheelSoundSlot(seg.case), wheelDefaultSound(seg.effect))
  }, [replay, run, state, configKey])

  if (!state) return <main className="velvet-stage fixed inset-0" />
  const { config, view } = state
  // Une modification remet la roue à l'arrêt.
  const wheel: WheelView = run?.config === configKey ? run.wheel : { spin: 0, teamId: 'a', pool: wheelSegments(config).map((_, i) => i), segment: null, startedAt: null, calledBy: 'Léo' }
  if (view === 'tv') {
    return <main className="velvet-stage fixed inset-0"><JokerWheel key={wheel.spin} wheel={wheel} config={config} teams={TEAMS} replay={{ n: replay }} /></main>
  }
  return (
    <main className="velvet-stage flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-5 text-cream">
      <WheelLauncher key={wheel.spin} code="" token="" wheel={wheel} config={config} locked={false} myTeamId="a" teams={TEAMS} demo />
      {wheel.startedAt === null ? (
        <div className="flex w-full flex-col items-center gap-2" inert>
          <p className="text-sm text-cream/60">Avant chaque jeu :</p>
          <WheelCall code="" token="" config={config} used={0} locked={false} />
        </div>
      ) : null}
    </main>
  )
}
