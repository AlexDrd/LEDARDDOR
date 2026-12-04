'use client'

import type { PublicItemView, ScreenViewProps } from '../types'
import { classement, type ClassementContent } from './definition'
import { ScreenView } from './ScreenView'

const closed: ScreenViewProps['round'] = { status: 'closed', winner: null, team: { deadline: null, answered: [], results: [] } }

/** Aperçu : consigne, révélation du premier rang et résultat final (sans équipe). */
export function Preview({ content }: { content: ClassementContent }) {
  const n = content.items.length
  const steps: { step: number; title: string; round: ScreenViewProps['round'] }[] = [
    { step: 0, title: 'Consigne', round: null },
    ...(n > 0
      ? [{ step: 2, title: 'Révélation, premier rang', round: closed }, { step: n + 2, title: 'Résultat final', round: closed }]
      : []),
  ]
  return (
    <div className="flex flex-col gap-4">
      {steps.map(({ step, title, round }) => {
        const view: PublicItemView = { format: 'classement', step, data: classement.publicView(content, step) }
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
