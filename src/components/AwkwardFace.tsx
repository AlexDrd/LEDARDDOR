import type { CSSProperties } from 'react'
import { MonkeyHead } from '@/components/theme/MonkeyHead'

export interface AwkwardVariant {
  id: string
  label: string
  /** Bord d'où il sort ; il regarde toujours vers l'intérieur de l'écran, donc vers la réponse. */
  side: 'left' | 'right'
  /** Suspendu en haut de l'écran, la tête en bas. */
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
