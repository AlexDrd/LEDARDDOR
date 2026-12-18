import { focusStyle, type PhotoFocus } from '@/lib/photo-focus'

/**
 * Photo d'une case (le parent donne la taille, en `relative overflow-hidden`). Sans cadrage : la photo entière, jamais rognée
 * quelle que soit la forme de l'écran, et le vide autour comblé par la même photo, floutée.
 * Cadrée dans l'atelier : elle remplit la case autour du point choisi.
 */
export function FramedPhoto({ src, alt, focus }: { src: string; alt: string; focus: PhotoFocus | null | undefined }) {
  if (focus) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" style={focusStyle(focus)} />
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-contain" />
    </>
  )
}
