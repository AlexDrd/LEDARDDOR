import type { CropArea, Quality } from './definition'

type Point = { x: number; y: number }
/** En dessous (en % de la photo), c'est un clic et non un cadre. */
const MIN_SIDE = 4
const round = (v: number) => Math.round(v * 100) / 100

/** Rectangle tracé sur la photo affichée → zone en % (bornée à la photo) ; null s'il est trop petit. */
export function areaFromDrag(box: { left: number; top: number; width: number; height: number }, from: Point, to: Point): CropArea | null {
  const px = (v: number) => Math.min(100, Math.max(0, ((v - box.left) / box.width) * 100))
  const py = (v: number) => Math.min(100, Math.max(0, ((v - box.top) / box.height) * 100))
  const [x0, x1] = [px(from.x), px(to.x)].sort((a, b) => a - b)
  const [y0, y1] = [py(from.y), py(to.y)].sort((a, b) => a - b)
  if (x1 - x0 < MIN_SIDE || y1 - y0 < MIN_SIDE) return null
  return { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) }
}

/** Ce qu'on tire : le cadre entier, ou un de ses coins. */
export type Grab = 'move' | 'nw' | 'ne' | 'sw' | 'se'

/** Cadre déplacé ou agrandi de (dx, dy) % : il reste dans la photo, et le coin opposé ne bouge pas. */
export function dragArea(c: CropArea, grab: Grab, dx: number, dy: number): CropArea {
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, v))
  if (grab === 'move') return { ...c, x: round(clamp(c.x + dx, 0, 100 - c.w)), y: round(clamp(c.y + dy, 0, 100 - c.h)) }
  const [right, bottom] = [c.x + c.w, c.y + c.h]
  const x = grab.endsWith('w') ? clamp(c.x + dx, 0, right - MIN_SIDE) : c.x
  const y = grab.startsWith('n') ? clamp(c.y + dy, 0, bottom - MIN_SIDE) : c.y
  const x1 = grab.endsWith('e') ? clamp(right + dx, c.x + MIN_SIDE, 100) : right
  const y1 = grab.startsWith('s') ? clamp(bottom + dy, c.y + MIN_SIDE, 100) : bottom
  return { x: round(x), y: round(y), w: round(x1 - x), h: round(y1 - y) }
}

/** Zone en pixels de la photo source. */
export function areaPixels(width: number, height: number, c: CropArea) {
  const part = (pct: number, total: number) => Math.round((pct * total) / 100)
  return { left: part(c.x, width), top: part(c.y, height), width: Math.max(1, part(c.w, width)), height: Math.max(1, part(c.h, height)) }
}

/** Côté le plus long du zoom (pixels) et compression JPEG : l'allure d'une petite photo trouvée sur Internet. */
const LOOK: Record<Quality, { side: number; jpeg: number }> = { moyenne: { side: 240, jpeg: 0.55 }, basse: { side: 130, jpeg: 0.35 } }

/** Réduction à appliquer au zoom pour qu'il ait la qualité voulue (jamais d'agrandissement). */
export const softScale = (zoomSide: number, quality: Quality | undefined): number =>
  (quality ? Math.min(1, LOOK[quality].side / zoomSide) : 1)

/** Découpe la zone dans la photo, abîmée si demandé (navigateur uniquement) ; donne aussi la forme de la photo entière. */
export async function cutArea(source: Blob, crop: CropArea, quality?: Quality): Promise<{ zoom: Blob; ratio: number }> {
  const bitmap = await createImageBitmap(source)
  try {
    const p = areaPixels(bitmap.width, bitmap.height, crop)
    const scale = softScale(Math.max(p.width, p.height), quality)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(p.width * scale))
    canvas.height = Math.max(1, Math.round(p.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas indisponible')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, p.left, p.top, p.width, p.height, 0, 0, canvas.width, canvas.height)
    const zoom = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', quality ? LOOK[quality].jpeg : 0.9))
    return { zoom, ratio: bitmap.width / bitmap.height }
  } finally {
    bitmap.close()
  }
}
