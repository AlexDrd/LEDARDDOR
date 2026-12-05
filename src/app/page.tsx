import Link from 'next/link'
import { TrophyScene } from '@/components/TrophyScene'
import { JoinCodeForm } from '@/components/JoinCodeForm'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'

const STEPS = [
  { n: 'I', title: 'Scannez', text: 'le QR code affiché sur la télé' },
  { n: 'II', title: 'Choisissez', text: 'votre nom de scène' },
  { n: 'III', title: 'Triomphez', text: 'et repartez avec le Dard d’Or' },
]

/** Étoiles dorées fixes qui scintillent (opacité seule). */
const STARS = [
  { top: '14%', left: '14%', delay: '0s' },
  { top: '22%', left: '84%', delay: '0.8s' },
  { top: '58%', left: '9%', delay: '1.6s' },
  { top: '68%', left: '90%', delay: '0.4s' },
  { top: '8%', left: '50%', delay: '1.2s' },
  { top: '84%', left: '22%', delay: '2s' },
]

export default function Home() {
  return (
    <Stage drapes="wide" className="flex min-h-dvh flex-1 flex-col text-cream">
      {/* Lambrequin en haut de scène */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div className="valance h-10 md:h-14" />
      </div>

      {STARS.map((s, i) => (
        <span
          key={i}
          aria-hidden
          className="twinkle pointer-events-none absolute text-gold-light"
          style={{ top: s.top, left: s.left, animationDelay: s.delay }}
        >
          ✦
        </span>
      ))}

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-4 px-[10%] pb-8 pt-14 md:flex-row md:gap-12">
        <TrophyScene className="h-[40vh] w-full max-w-md md:h-[72vh] md:flex-1" />

        <div className="curtain-rise-late flex w-full max-w-sm flex-col items-center gap-6 text-center md:flex-1">
          <Brand size="lg" tagline="« Le quiz le plus prestigieux de la soirée »" />
          <JoinCodeForm compact />
          <div className="flex w-full items-center gap-3 text-xs tracking-[0.3em] text-cream/50">
            <span className="gold-rule flex-1" />
            OU
            <span className="gold-rule flex-1" />
          </div>
          <Link
            href="/animer"
            className="w-full rounded-full border-2 border-gold/80 px-6 py-3 text-base font-bold uppercase tracking-[0.15em] text-gold-light transition-colors hover:bg-gold/10 active:bg-gold/20"
          >
            Animer une soirée
          </Link>
        </div>
      </div>

      <ol className="curtain-rise-late relative z-10 mx-auto mb-8 grid w-full max-w-3xl grid-cols-3 gap-3 px-[10%] text-center">
        {STEPS.map((s) => (
          <li key={s.n} className="flex flex-col items-center gap-1">
            <span className="font-display text-sm font-bold text-gold">{s.n}</span>
            <span className="font-display text-sm font-bold tracking-[0.12em] text-cream md:text-base">{s.title.toUpperCase()}</span>
            <span className="font-elegant text-sm italic text-cream/65 md:text-base">{s.text}</span>
          </li>
        ))}
      </ol>

      {/* Le grand rideau s'ouvre à l'arrivée */}
      <div aria-hidden className="curtain-gone pointer-events-none fixed inset-0 z-50 flex overflow-hidden">
        <div className="curtain-open-left velvet-drape relative h-full w-1/2">
          <div className="absolute inset-y-0 right-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
        </div>
        <div className="curtain-open-right velvet-drape relative h-full w-1/2">
          <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
        </div>
      </div>
    </Stage>
  )
}
