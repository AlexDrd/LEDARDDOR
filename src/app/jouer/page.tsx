import Link from 'next/link'
import { Stage } from '@/components/theme/Stage'
import { Brand } from '@/components/theme/Brand'
import { TrophyScene } from '@/components/TrophyScene'
import { JoinCodeForm } from '@/components/JoinCodeForm'

export default function JouerPage() {
  return (
    <Stage drapes="thin" className="flex min-h-dvh flex-col items-center gap-8 px-8 pb-10 pt-12 text-cream">
      <div className="curtain-rise flex flex-col items-center gap-5">
        <TrophyScene className="h-48 w-56" />
        <Brand size="md" tagline="Entrez dans la salle de cérémonie" />
      </div>

      <JoinCodeForm autoFocus />
      <p className="-mt-3 text-center font-elegant text-lg italic text-cream/70">
        Le code s&apos;affiche à l&apos;écran, sous le QR code.
      </p>

      <div className="gold-rule mt-auto w-40" />
      <Link href="/" className="text-sm tracking-[0.2em] text-cream/60 underline-offset-4 hover:underline">
        ← RETOUR À L&apos;ACCUEIL
      </Link>
    </Stage>
  )
}
