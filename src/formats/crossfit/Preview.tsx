'use client'

import type { PublicItemView, ScreenViewProps } from '../types'
import { crossfit, type CrossfitContent } from './definition'
import { ScreenView } from './ScreenView'

const STEPS: { title: string; round: ScreenViewProps['round'] }[] = [
  { title: 'Vote', round: { status: 'open', winner: null, team: { deadline: null, answered: [], results: null } } },
  { title: 'Révélation', round: { status: 'closed', winner: null, team: { deadline: null, answered: [], results: [] } } },
]

/** Aperçu de la première photo : zoomée, puis entière avec la réponse (sans équipe). */
export function Preview({ content }: { content: CrossfitContent }) {
  return (
    <div className="flex flex-col gap-4">
      {STEPS.map(({ title, round }, step) => {
        const view: PublicItemView = { format: 'crossfit', step, data: crossfit.publicView(content, step) }
        return (
          <section key={title} className="overflow-hidden rounded-2xl bg-black/30 p-3">
            <h3 className="mb-2 text-sm text-cream/70">{title}</h3>
            <div className="h-[100vh] w-[100vw]" style={{ zoom: 0.3 }}><ScreenView view={view} round={round} teams={[]} /></div>
          </section>
        )
      })}
    </div>
  )
}
