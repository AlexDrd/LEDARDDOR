import { announcement } from '@/formats/intros'
import type { FormatId } from '@/formats/types'
import { TitleLines } from './ProgrammeFx'

/** Écran d'annonce d'un jeu : le nom et l'accroche, l'animateur explique la règle à l'oral. Jeu surprise : la catégorie, puis le jeu éclate. */
export function GameIntro({ step = 0, ...intro }: { format: FormatId; variant?: string; surprise?: boolean; step?: number }) {
  const t = announcement(intro, step)
  return (
    <div key={t.title} className={`${intro.surprise && step > 0 ? 'pg-pop ' : ''}flex max-w-[80vw] flex-col items-center gap-10 text-center`}>
      <h1 className="gold-text text-balance font-display text-[10rem] font-black leading-none"><TitleLines title={t.title} /></h1>
      <div className="gold-rule w-[50vw]" />
      <p className="font-elegant text-7xl italic text-cream">« {t.tagline} »</p>
    </div>
  )
}

/**
 * Changement d'épreuve : le rideau se ferme sur l'écran (vide), puis s'ouvre sur l'annonce.
 * Le contenu n'apparaît qu'une fois le rideau fermé (classe `curtain-content`).
 */
export function CurtainSweep() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 flex overflow-hidden">
      <div className="curtain-sweep-left velvet-drape relative h-full w-1/2">
        <div className="absolute inset-y-0 right-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
      </div>
      <div className="curtain-sweep-right velvet-drape relative h-full w-1/2">
        <div className="absolute inset-y-0 left-0 w-2 bg-[linear-gradient(180deg,#f1d27a,#c9a24b,#7a5520)]" />
      </div>
    </div>
  )
}
