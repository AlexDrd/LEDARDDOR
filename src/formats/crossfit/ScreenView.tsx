'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import type { TeamView } from '@/engine/snapshot'
import { mediaUrl } from '@/client/media'
import { FinderIcon } from '@/components/AvatarIcon'
import { Countdown } from '@/components/Countdown'
import { TeamDot } from '@/components/TeamDot'
import type { ScreenViewProps } from '../types'
import { CHOICES, cropSchema, type Choice, type CropArea } from './definition'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && v > 0 ? v : 1)

/** La photo entière part du morceau zoomé et s'ouvre peu à peu ; tant qu'elle charge, le morceau reste affiché. */
function Picture({ zoom, zoomRatio, photo, ratio, crop }: { zoom: string; zoomRatio: number; photo: string; ratio: number; crop: CropArea | null }) {
  const [ready, setReady] = useState(false)
  const opening = !!photo && !!crop
  const run = opening && ready
  const style = {
    '--r0': zoomRatio, '--r1': ratio,
    ...(crop ? { '--x': `${(-crop.x / crop.w) * 100}%`, '--y': `${(-crop.y / crop.h) * 100}%`, '--w': `${10000 / crop.w}%`, '--h': `${10000 / crop.h}%` } : {}),
  } as CSSProperties
  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center [container-type:size]">
      <div className={`unzoom relative overflow-hidden rounded-3xl border-[0.6vh] border-gold bg-black/40 shadow-[0_0_6vh_rgba(232,199,122,0.35)] ${run ? 'unzoom-run' : ''}`} style={style}>
        {opening ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(photo)} alt="La photo en entier" onLoad={() => setReady(true)} ref={(el) => { if (el?.complete && el.naturalWidth) setReady(true) }}
            className="unzoom-photo absolute max-w-none object-cover" />
        ) : null}
        {zoom && !run ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(zoom)} alt="Photo zoomée à deviner" className="absolute inset-0 h-full w-full object-cover" />
        ) : null}
      </div>
    </div>
  )
}

function Panel({ choice, state, children }: { choice: Choice; state: 'vote' | 'win' | 'lost'; children?: ReactNode }) {
  const look = state === 'win' ? 'unzoom-win border-gold text-gold' : `border-cream/30 bg-black/25 text-cream ${state === 'lost' ? 'unzoom-lost' : ''}`
  return (
    <div className="flex min-w-0 flex-col items-center gap-[3vh]">
      <p className={`w-full rounded-3xl border-[0.6vh] px-[0.4vw] py-[4vh] text-center font-display text-[2.3vw] font-black leading-tight ${look}`}>{CHOICES[choice]}</p>
      <div className="flex min-h-[7vh] flex-wrap items-center justify-center gap-[0.8vw]">{children}</div>
    </div>
  )
}

/** Une photo en gros plan au milieu, les deux choix de chaque côté ; puis la photo en entier, et qui a voté quoi. */
export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const d = view.data
  const winner = d.winner === 'A' || d.winner === 'B' ? d.winner : null
  const crop = cropSchema.safeParse(d.crop)
  const team = round?.team
  const results = winner ? team?.results ?? [] : []
  const teamOf = (id: string) => teams.find((t) => t.id === id)
  const answered = (team?.answered ?? []).map(teamOf).filter((t): t is TeamView => !!t)
  const none = results.filter((r) => r.answer === null).map((r) => teamOf(r.teamId)).filter((t): t is TeamView => !!t)
  const caption = str(d.caption)

  const side = (choice: Choice) => (
    <Panel choice={choice} state={winner === null ? 'vote' : winner === choice ? 'win' : 'lost'}>
      {results.filter((r) => r.answer === choice).map((r) => {
        const t = teamOf(r.teamId)
        return t ? (
          <span key={r.teamId} className="unzoom-after inline-flex items-center gap-1">
            {r.correct ? <FinderIcon player={r.player} size="6vh" /> : null}
            <TeamDot team={t} size="6vh" mark={r.correct ? '✓' : '✗'} label={`${t.name} : ${r.correct ? 'bonne réponse' : 'mauvaise réponse'}`} />
          </span>
        ) : null
      })}
    </Panel>
  )

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-[2vh] overflow-hidden px-[1vw] py-[2vh]">
      <div className="flex h-[9vh] w-full shrink-0 items-center justify-center gap-[3vw]">
        <h1 className="gold-text font-display text-[3.4vw] font-black leading-[1.35]">CrossFit ou gang bang ?</h1>
        {num(d.photoCount) > 1 ? <p className="text-[2.6vw] font-bold tabular-nums text-cream/70">{(typeof d.photoIndex === 'number' ? d.photoIndex : 0) + 1} / {num(d.photoCount)}</p> : null}
        {winner ? null : round?.status === 'closed'
          ? <p className="text-[2.6vw] font-bold text-gold">Vote terminé</p>
          : <Countdown deadline={team?.deadline ?? null} className="text-[2.6vw] font-bold tabular-nums text-gold" />}
      </div>
      <div className="grid min-h-0 w-full flex-1 grid-cols-[15vw_minmax(0,1fr)_15vw] grid-rows-[minmax(0,1fr)] items-center gap-[2vw]">
        {side('A')}
        <Picture key={`${String(d.photoIndex)}:${str(d.zoom)}`} zoom={str(d.zoom)} zoomRatio={num(d.zoomRatio)} photo={str(d.photo)} ratio={num(d.ratio)} crop={crop.success ? crop.data : null} />
        {side('B')}
      </div>
      {/* Hauteur fixe : l'arrivée des votes ou de la chute ne bouge pas la photo. */}
      <div className="flex h-[8vh] w-full shrink-0 items-center justify-center gap-[2vw] overflow-hidden">
        {winner ? (
          <>
            {caption ? <p className="unzoom-after line-clamp-1 font-elegant text-[2.4vw] italic text-cream">{caption}</p> : null}
            {none.length ? (
              <span className="unzoom-after inline-flex items-center gap-[0.6vw] text-[1.5vw] text-cream/60">Pas de vote {none.map((t) => <TeamDot key={t.id} team={t} mark="—" dim size="4vh" />)}</span>
            ) : null}
          </>
        ) : answered.map((t) => <TeamDot key={t.id} team={t} label={`${t.name} a voté`} />)}
      </div>
    </div>
  )
}
