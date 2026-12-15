import Link from 'next/link'
import { Suspense } from 'react'
import { HomeJoin } from '@/components/HomeLobby'
import { TrophyScene } from '@/components/TrophyScene'
import { JoinCodeForm } from '@/components/JoinCodeForm'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { CurtainReveal } from '@/components/theme/CurtainReveal'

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
    <Stage drapes="wide" className="home-fluid flex h-dvh flex-col overflow-hidden text-cream">
      {/* Lambrequin en haut de scène */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div className="valance h-[2.5em] md:h-[3em]" />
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

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[76em] flex-1 flex-col items-center justify-center gap-[1em] px-[9%] pb-[1em] pt-[3.2em] md:flex-row md:gap-[2em]">
        <TrophyScene className="min-h-[6em] w-full max-w-[28em] flex-1 md:max-w-none md:flex-[1.1] md:self-stretch" />

        <div className="curtain-rise-late flex w-full max-w-[26em] shrink-0 flex-col items-center gap-[1.5em] text-center md:flex-1">
          <Brand size="fluid" tagline="« Le quiz le plus prestigieux de la soirée »" />
          <Suspense fallback={<JoinCodeForm compact />}>
            <HomeJoin />
          </Suspense>
          <div className="flex w-full max-w-[24em] items-center gap-[0.75em] text-[0.75em] tracking-[0.3em] text-cream/50">
            <span className="gold-rule flex-1" />
            OU
            <span className="gold-rule flex-1" />
          </div>
          <Link
            href="/animer"
            className="w-full max-w-[24em] rounded-full border-2 border-gold/80 px-[1.5em] py-[0.75em] text-[1em] font-bold uppercase tracking-[0.15em] text-gold-light transition-colors hover:bg-gold/10 active:bg-gold/20"
          >
            Animer une soirée
          </Link>
        </div>
      </div>

      <ol className="home-steps curtain-rise-late relative z-10 mx-auto mb-[1.5em] grid w-full max-w-[48em] shrink-0 grid-cols-3 gap-[0.75em] px-[10%] text-center">
        {STEPS.map((s) => (
          <li key={s.n} className="flex flex-col items-center gap-1">
            <span className="font-display text-[0.875em] font-bold text-gold">{s.n}</span>
            <span className="font-display text-[0.875em] font-bold tracking-[0.12em] text-cream md:text-[0.95em]">{s.title.toUpperCase()}</span>
            <span className="font-elegant text-[0.875em] italic text-cream/65 md:text-[0.95em]">{s.text}</span>
          </li>
        ))}
      </ol>

      {/* Le grand rideau : fermé à la première visite, l'animateur le lève */}
      <CurtainReveal />
    </Stage>
  )
}
