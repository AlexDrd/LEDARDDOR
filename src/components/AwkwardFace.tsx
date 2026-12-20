import type { CSSProperties } from 'react'
import { MonkeyHead } from '@/components/theme/MonkeyHead'

export interface AwkwardVariant {
  id: string
  label: string
  /** Moitié de l'écran où il se tient ; il regarde toujours vers l'intérieur, donc vers la réponse. */
  side: 'left' | 'right'
  /** La tête en bas : il tombe toujours du haut. */
  hanging?: boolean
  filter?: string
  /** Mouvement pendant l'apparition (classe de globals.css). */
  motion?: string
  /** Plusieurs têtes qui se chevauchent. */
  copies?: number
}

/** Les variantes du singe gêné, dans l'ordre où elles défilent : deux voisines ne se ressemblent pas. */
export const AWKWARD_VARIANTS: AwkwardVariant[] = [
  { id: 'classique', label: 'Le classique', side: 'left' },
  { id: 'noir-blanc', label: 'Noir et blanc dramatique', side: 'right', filter: 'grayscale(1) contrast(1.45)', motion: 'awkward-zoom' },
  { id: 'envers', label: 'La tête en bas', side: 'left', hanging: true },
  { id: 'panique', label: 'Panique', side: 'right', filter: 'saturate(1.6)', motion: 'awkward-shake' },
  { id: 'trio', label: 'Toute la famille juge', side: 'left', copies: 3 },
  { id: 'vieux-film', label: 'Vieux film', side: 'right', filter: 'sepia(1) contrast(1.2) brightness(0.95)', motion: 'awkward-flicker' },
  { id: 'miroir', label: 'Le lent demi-tour', side: 'left', motion: 'awkward-turn' },
  { id: 'negatif', label: 'Négatif', side: 'right', filter: 'invert(1)' },
  { id: 'envers-noir-blanc', label: 'Tête en bas, noir et blanc', side: 'right', hanging: true, filter: 'grayscale(1) contrast(1.45)' },
]

/** Variante de la n-ième apparition (n à partir de 1). */
export const awkwardVariant = (n: number): AwkwardVariant => AWKWARD_VARIANTS[(Math.max(1, n) - 1) % AWKWARD_VARIANTS.length]

/** Hasard reproductible : la télé ne change pas de tirage en plein milieu d'une apparition. */
function seeded(i: number, salt: number, seed: number): number {
  const v = Math.sin((i + 1) * 12.9898 + salt * 78.233 + seed * 37.719) * 43758.5453
  return v - Math.floor(v)
}

export type Edge = 'left' | 'right' | 'top' | 'bottom'
const EDGES: Edge[] = ['left', 'right', 'top', 'bottom']
/** Une apparition : où il s'arrête (x, y en % : 0 = collé à gauche ou en haut, 100 = collé à droite ou en bas) et le bord d'où il surgit. */
export interface AwkwardSpot { variant: AwkwardVariant; x: number; y: number; from: Edge }

/** La n-ième apparition, lancée à l'instant `at` : n'importe où sur l'écran, en arrivant de n'importe quel bord. `random` : variante au hasard. */
export function awkwardSpot(n: number, at: number, random = false): AwkwardSpot {
  const seed = at % 100000
  const v = random ? AWKWARD_VARIANTS[Math.floor(seeded(n, 4, seed) * AWKWARD_VARIANTS.length)] : awkwardVariant(n)
  const x = seeded(n, 1, seed) * 100
  return {
    variant: { ...v, side: x < 50 ? 'left' : 'right' },
    x, y: seeded(n, 2, seed) * 100,
    from: v.hanging ? 'top' : EDGES[Math.floor(seeded(n, 3, seed) * EDGES.length)],
  }
}

const CROWD_COLS = 6
const CROWD_ROWS = 4

/** Une tête de la foule : centre en % de l'écran, hauteur en vh, inclinaison en degrés, retard d'apparition en ms. */
export interface CrowdHead { variant: AwkwardVariant; x: number; y: number; size: number; tilt: number; delay: number }

/** La n-ième foule de singes : une tête par case d'une grille invisible, un peu décalée, pour couvrir tout l'écran sans trou. */
export function awkwardCrowd(n: number): CrowdHead[] {
  const rand = (i: number, salt: number) => seeded(i, salt, n)
  return Array.from({ length: CROWD_COLS * CROWD_ROWS }, (_, i) => {
    const x = ((i % CROWD_COLS) + 0.3 + rand(i, 1) * 0.4) * (100 / CROWD_COLS)
    const y = (Math.floor(i / CROWD_COLS) + 0.35 + rand(i, 2) * 0.3) * (100 / CROWD_ROWS)
    return {
      variant: { ...awkwardVariant(n + i), side: x < 50 ? 'left' : 'right', copies: 1 },
      x, y, size: 27 + rand(i, 3) * 9, tilt: rand(i, 4) * 36 - 18, delay: Math.round(rand(i, 5) * 250),
    }
  })
}

/** Faut-il retourner l'image pour qu'elle regarde la réponse ? L'image de l'organisateur regarde à droite, le singe doré à gauche. */
export function isFlipped(v: Pick<AwkwardVariant, 'side' | 'hanging'>, looksRight: boolean): boolean {
  const wantsRight = v.side === 'left'
  // Tête en bas = demi-tour complet : le regard s'inverse aussi.
  const seen = v.hanging ? !looksRight : looksRight
  return seen !== wantsRight
}

/** Le singe gêné, dans une de ses variantes. `size` : hauteur d'une tête (ex. « 17vh »). */
export function AwkwardFace({ variant: v, image, size }: { variant: AwkwardVariant; image?: string; size: string }) {
  const pose: CSSProperties = {
    filter: v.filter,
    transform: `${v.hanging ? 'rotate(180deg) ' : ''}${isFlipped(v, !!image) ? 'scaleX(-1)' : ''}`.trim() || undefined,
  }
  return (
    <span className="relative isolate flex shrink-0 items-end">
      {Array.from({ length: v.copies ?? 1 }, (_, i) => (
        // Les têtes suivantes rapetissent et dépassent derrière la première.
        <span key={i} className={`relative block shrink-0 ${v.motion ?? ''}`} style={{ height: `calc(${size} * ${1 - i * 0.18})`, marginLeft: i > 0 ? `calc(${size} * -0.22)` : undefined, zIndex: -i }}>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="h-full w-auto max-w-none rounded-2xl" style={pose} />
          ) : (
            <span className="block h-full" style={pose}><MonkeyHead className="h-full w-auto" /></span>
          )}
        </span>
      ))}
    </span>
  )
}
