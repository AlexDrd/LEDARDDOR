'use client'

import type { PublicItemView, ScreenViewProps } from '../types'
import { justePrix, type JustePrixContent } from './definition'
import { ScreenView } from './ScreenView'

const closed: ScreenViewProps['round'] = { status: 'closed', winner: null, team: { deadline: null, answered: [], results: [] } }

/** Aperçu : présentation, révélation du total, ticket aux prix cachés et récapitulatif final (sans équipe). */
export function Preview({ content }: { content: JustePrixContent }) {
  const n = content.items.length
  const steps: { step: number; title: string; round: ScreenViewProps['round'] }[] = [
    { step: 0, title: 'Présentation', round: null },
    ...(n > 0
      ? [
          { step: 2, title: 'Révélation du total', round: closed },
          { step: 3, title: 'Ticket de caisse, prix cachés', round: closed },
          { step: 4, title: 'Récapitulatif final', round: closed },
        ]
      : []),
  ]
  return (
    <div className="flex flex-col gap-4">
      {steps.map(({ step, title, round }) => {
        const view: PublicItemView = { format: 'juste-prix', step, data: justePrix.publicView(content, step) }
        return (
          <section key={step} className="overflow-hidden rounded-2xl bg-black/30 p-3">
            <h3 className="mb-2 text-sm text-cream/70">{title}</h3>
            <div className="origin-top-left" style={{ zoom: 0.3 }}>
              <ScreenView view={view} round={round} teams={[]} />
            </div>
          </section>
        )
      })}
    </div>
  )
}
