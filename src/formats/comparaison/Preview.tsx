'use client'

import type { PublicItemView, ScreenViewProps } from '../types'
import { comparaison, type ComparaisonContent } from './definition'
import { ScreenView } from './ScreenView'

const vote: ScreenViewProps['round'] = { status: 'open', winner: null, team: { deadline: null, answered: [], results: null } }
const reveal: ScreenViewProps['round'] = { status: 'closed', winner: null, team: { deadline: null, answered: [], results: [] } }

/** Aperçu : consigne, puis vote et révélation de la première paire (sans équipe). */
export function Preview({ content }: { content: ComparaisonContent }) {
  const steps: { step: number; title: string; round: ScreenViewProps['round'] }[] = [
    { step: 0, title: 'Consigne', round: null },
    ...(content.pairs.length > 0
      ? [{ step: 1, title: 'Vote, paire 1', round: vote }, { step: 2, title: 'Révélation, paire 1', round: reveal }]
      : []),
  ]
  return (
    <div className="flex flex-col gap-4">
      {steps.map(({ step, title, round }) => {
        const view: PublicItemView = { format: 'comparaison', step, data: comparaison.publicView(content, step) }
        return (
          <section key={step} className="overflow-hidden rounded-2xl bg-[#16222b] p-3">
            <h3 className="mb-2 text-sm text-white/70">{title}</h3>
            <div className="origin-top-left" style={{ zoom: 0.3 }}>
              <ScreenView view={view} round={round} teams={[]} />
            </div>
          </section>
        )
      })}
    </div>
  )
}
