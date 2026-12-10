'use client'

import type { PublicItemView } from '../types'
import { raciste, type RacisteContent } from './definition'
import { ScreenView } from './ScreenView'

/** Aperçu des trois étapes, tel que /ecran les affichera (mêmes publicView et ScreenView). */
export function Preview({ content }: { content: RacisteContent }) {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2].map((step) => {
        const view: PublicItemView = { format: 'raciste', step, data: raciste.publicView(content, step) }
        return (
          <section key={step} className="overflow-hidden rounded-2xl bg-black/30 p-3">
            <h3 className="mb-2 text-sm text-cream/70">Étape {step + 1}{step === 0 ? ' : la tête' : step === 1 ? ' : le nom en indice' : ' : le pays'}</h3>
            <div className="h-[324px] origin-top-left" style={{ zoom: 0.3 }}>
              <ScreenView view={view} round={null} teams={[]} />
            </div>
          </section>
        )
      })}
    </div>
  )
}
