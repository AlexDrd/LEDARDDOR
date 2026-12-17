'use client'

import { focusFromPoint, focusStyle, type PhotoFocus } from '@/lib/photo-focus'

const ZOOM_DEFAULT = 1.6

/**
 * Cadrage d'une photo pour l'écran : un clic sur le visage (photo entière à gauche), un curseur pour le zoom,
 * et à droite la case telle qu'elle sera à la télé (portrait, comme les têtes du jeu du raciste).
 */
export function FocusPicker({ src, alt, focus, onChange }: {
  src: string
  alt: string
  focus: PhotoFocus | undefined
  onChange: (focus: PhotoFocus | undefined) => void
}) {
  function pick(e: React.MouseEvent<HTMLImageElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    onChange({ ...focusFromPoint(box, e.clientX, e.clientY), zoom: focus?.zoom ?? ZOOM_DEFAULT })
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-black/25 p-3">
      <p className="text-sm text-cream/80">Cadrage : clique sur le visage, puis règle le zoom. À droite, la case telle qu&apos;elle sera à la télé.</p>
      <div className="flex flex-wrap items-start gap-4">
        <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- photo entière, le clic donne le point du visage */}
          <img src={src} alt={alt} onClick={pick} className="block max-h-72 w-auto max-w-full cursor-crosshair rounded-xl" />
          {focus ? (
            <span aria-hidden className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-gold shadow-[0_0_0_2px_#000]"
              style={{ left: `${focus.x}%`, top: `${focus.y}%` }} />
          ) : null}
        </div>
        <div className="relative h-64 w-40 shrink-0 overflow-hidden rounded-2xl border-4 border-gold bg-black/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" style={focusStyle(focus)} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">Zoom
          <input type="range" min={1} max={4} step={0.1} value={focus?.zoom ?? 1} disabled={!focus}
            onChange={(e) => focus && onChange({ ...focus, zoom: Number(e.target.value) })} className="w-48 accent-gold" />
          <span className="w-10 tabular-nums">{focus ? `×${focus.zoom.toFixed(1)}` : '—'}</span>
        </label>
        <button type="button" disabled={!focus} onClick={() => onChange(undefined)} className="rounded-xl bg-white/15 px-3 py-1.5 text-sm disabled:opacity-40">
          Sans cadrage
        </button>
      </div>
    </div>
  )
}
