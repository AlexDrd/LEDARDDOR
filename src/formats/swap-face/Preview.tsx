'use client'

import type { PublicItemView } from '../types'
import { swapFace, type SwapFaceContent } from './definition'
import { ScreenView } from './ScreenView'

/** Aperçu des trois étapes, tel que /ecran les affichera (mêmes publicView et ScreenView). */
export function Preview({ content }: { content: SwapFaceContent }) {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2].map((step) => {
        const view: PublicItemView = { format: 'swap-face', step, data: swapFace.publicView(content, step) }
        return (
          <section key={step} className="overflow-hidden rounded-2xl bg-[#16222b] p-3">
            <h3 className="mb-2 text-sm text-white/70">Étape {step + 1}</h3>
            <div className="origin-top-left" style={{ zoom: 0.3 }}>
              <ScreenView view={view} round={null} teams={[]} />
            </div>
          </section>
        )
      })}
    </div>
  )
}
