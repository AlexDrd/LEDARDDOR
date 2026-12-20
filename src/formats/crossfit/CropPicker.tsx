'use client'

import { useRef, useState } from 'react'
import { areaFromDrag, dragArea, type Grab } from './crop'
import type { CropArea } from './definition'

const CORNERS: { grab: Grab; at: string }[] = [
  { grab: 'nw', at: 'left-0 top-0 cursor-nwse-resize' },
  { grab: 'ne', at: 'right-0 top-0 cursor-nesw-resize' },
  { grab: 'sw', at: 'bottom-0 left-0 cursor-nesw-resize' },
  { grab: 'se', at: 'bottom-0 right-0 cursor-nwse-resize' },
]

/**
 * La photo entière avec le cadre du zoom : on le déplace, on tire ses coins, ou on en trace un nouveau à côté
 * (souris ou doigt). En dessous, le zoom tel qu'il sera à la télé :
 * en direct pendant le réglage, puis le vrai fichier (`baked`), dans sa qualité finale.
 */
export function CropPicker({ src, crop, baked, onChange }: { src: string; crop: CropArea | null; baked?: string; onChange: (crop: CropArea) => void }) {
  const drag = useRef<{ x: number; y: number; grab: Grab | null } | null>(null)
  const [draft, setDraft] = useState<CropArea | null>(null)
  const [ratio, setRatio] = useState<number | null>(null)
  const shown = draft ?? crop

  function area(e: React.PointerEvent<HTMLDivElement>): CropArea | null {
    const d = drag.current
    if (!d) return null
    const box = e.currentTarget.getBoundingClientRect()
    return d.grab && crop
      ? dragArea(crop, d.grab, ((e.clientX - d.x) / box.width) * 100, ((e.clientY - d.y) / box.height) * 100)
      : areaFromDrag(box, d, { x: e.clientX, y: e.clientY })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative w-fit max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, grab: ((e.target as HTMLElement).dataset.grab as Grab | undefined) ?? null }
        }}
        onPointerMove={(e) => { if (drag.current) setDraft(area(e)) }}
        onPointerUp={(e) => {
          const moved = drag.current && (drag.current.x !== e.clientX || drag.current.y !== e.clientY)
          const done = moved ? area(e) : null
          drag.current = null
          setDraft(null)
          if (done) onChange(done)
        }}
        onPointerCancel={() => { drag.current = null; setDraft(null) }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo entière, le cadre se règle dessus */}
        <img src={src} alt="Photo entière" draggable={false} className="pointer-events-none block max-h-[32rem] w-auto max-w-full"
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
          ref={(el) => { if (el?.complete && el.naturalWidth) setRatio(el.naturalWidth / el.naturalHeight) }} />
        {shown ? (
          <div data-grab="move" className="absolute cursor-move border-4 border-gold shadow-[0_0_0_100vmax_rgba(0,0,0,0.6)]"
            style={{ left: `${shown.x}%`, top: `${shown.y}%`, width: `${shown.w}%`, height: `${shown.h}%` }}>
            {CORNERS.map(({ grab, at }) => (
              <span key={grab} data-grab={grab} className={`absolute -m-1 h-7 w-7 rounded-md border-2 border-black/50 bg-gold ${at}`} />
            ))}
          </div>
        ) : null}
      </div>
      {shown && ratio ? (
        <figure className="flex flex-col gap-1">
          <figcaption className="text-sm text-cream/80">Ce que la télé montre pendant le vote</figcaption>
          <div className="relative h-56 max-w-full self-start overflow-hidden rounded-2xl border-4 border-gold" style={{ aspectRatio: (ratio * shown.w) / shown.h }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="absolute max-w-none"
              style={{ left: `${(-shown.x / shown.w) * 100}%`, top: `${(-shown.y / shown.h) * 100}%`, width: `${10000 / shown.w}%`, height: `${10000 / shown.h}%` }} />
            {baked && !draft ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={baked} alt="Zoom" className="absolute inset-0 h-full w-full object-cover" />
            ) : null}
          </div>
        </figure>
      ) : null}
    </div>
  )
}
