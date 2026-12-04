'use client'

import { useEffect, useRef, useState } from 'react'
import { btn } from '@/components/AtelierShell'
import { MAX_ZOOM, clampCrop, cropRect, renderCrop, userMessage, type Crop } from '@/client/image-tools'

const FRAME = 288

/** Cadrage carré : déplacer l'image au pointeur, zoomer au curseur ; l'aperçu correspond exactement à renderCrop. */
export function CropBox({ source, onDone, onCancel }: { source: Blob; onDone: (cropped: Blob) => void; onCancel: () => void }) {
  const imgRef = useRef<HTMLImageElement>(null)
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null)
  const [crop, setCrop] = useState<Crop>({ zoom: 1, cx: 0.5, cy: 0.5 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null)

  useEffect(() => {
    const u = URL.createObjectURL(source)
    if (imgRef.current) imgRef.current.src = u
    return () => URL.revokeObjectURL(u)
  }, [source])

  const rect = dims ? cropRect(dims.w, dims.h, crop) : null
  const scale = rect ? FRAME / rect.size : 1

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!dims || busy) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, crop }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || !dims || busy) return
    const r = cropRect(dims.w, dims.h, d.crop)
    const k = r.size / FRAME // px du cadre -> px source
    // Glisser l'image vers la droite déplace le centre du carré vers la gauche.
    const cx = d.crop.cx - ((e.clientX - d.x) * k) / dims.w
    const cy = d.crop.cy - ((e.clientY - d.y) * k) / dims.h
    setCrop(clampCrop(dims.w, dims.h, { zoom: d.crop.zoom, cx, cy }))
  }

  function endDrag() {
    drag.current = null
  }

  function onZoom(zoom: number) {
    if (!dims || busy) return
    setCrop((c) => clampCrop(dims.w, dims.h, { ...c, zoom }))
  }

  async function validate() {
    setBusy(true)
    setError(null)
    try {
      const out = await renderCrop(source, crop)
      // Pas de setBusy(false) après onDone : le parent démonte le cadrage.
      onDone(out)
    } catch (e) {
      setError(userMessage(e, 'Cadrage impossible, essaie une autre image.'))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{ width: FRAME, height: FRAME, touchAction: 'none' }}
        className="relative cursor-grab overflow-hidden rounded-2xl bg-black/40 active:cursor-grabbing"
      >
        {
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            alt="Photo à cadrer"
            draggable={false}
            onError={() => setBroken(true)}
            onLoad={(e) => {
              setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
              setCrop({ zoom: 1, cx: 0.5, cy: 0.5 })
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              maxWidth: 'none',
              width: dims ? dims.w : undefined,
              height: dims ? dims.h : undefined,
              transformOrigin: '0 0',
              transform: rect ? `translate(${-rect.x * scale}px, ${-rect.y * scale}px) scale(${scale})` : 'none',
              visibility: rect ? 'visible' : 'hidden',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          />
        }
      </div>
      {broken ? <p role="alert" className="text-sm text-red-300">Image illisible, essaie une autre image.</p> : null}
      <label className="flex w-full max-w-72 items-center gap-2 text-sm">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          disabled={busy}
          onChange={(e) => onZoom(Number(e.target.value))}
          className="flex-1"
        />
      </label>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className="min-h-12 rounded-2xl bg-white/15 px-5 py-2 font-bold disabled:opacity-50">Annuler</button>
        <button type="button" disabled={busy || !dims} onClick={() => void validate()} className={btn}>Valider</button>
      </div>
    </div>
  )
}
