import { z } from 'zod'
import type { CSSProperties } from 'react'

/**
 * Cadrage d'une photo dans une case : `x`, `y` = point du visage sur la photo entière (en %), `zoom` ≥ 1.
 * Rendu CSS seulement (object-fit: cover) : le point choisi garde sa place relative dans la case, et le zoom
 * se fait autour de lui, sans jamais laisser de bord vide.
 */
export interface PhotoFocus { x: number; y: number; zoom: number }

export const photoFocusSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  zoom: z.number().min(1).max(4),
})

/** Style de l'<img> (object-cover) ; sans cadrage, calée sur le haut, là où est souvent la tête. */
export function focusStyle(f: PhotoFocus | undefined | null): CSSProperties {
  if (!f) return { objectPosition: '50% 0%' }
  const pos = `${f.x}% ${f.y}%`
  return f.zoom > 1 ? { objectPosition: pos, transform: `scale(${f.zoom})`, transformOrigin: pos } : { objectPosition: pos }
}

/** Point cliqué sur la photo affichée en entier → position en % (arrondie, bornée à 0–100). */
export function focusFromPoint(box: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): { x: number; y: number } {
  const pct = (v: number) => Math.round(Math.min(100, Math.max(0, v * 100)))
  return { x: pct((clientX - box.left) / box.width), y: pct((clientY - box.top) / box.height) }
}

/** Cadrage lu d'une vue publique (donnée non typée) ; null s'il est absent ou invalide. */
export function readFocus(v: unknown): PhotoFocus | null {
  const r = photoFocusSchema.safeParse(v)
  return r.success ? r.data : null
}
