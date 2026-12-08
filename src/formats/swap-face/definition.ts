import { z } from 'zod'
import type { FormatDef } from '../types'

export interface Person { first: string; last: string }
export interface SwapFaceContent {
  personA: Person
  personB: Person
  swappedNames: [string, string]
  swapImages: string[] // 1 ou 2 chemins de stockage
  originalImages: [string, string] // photo de A, photo de B
  note?: string
}

export function deriveSwappedNames(a: Person, b: Person): [string, string] {
  return [`${a.first} ${b.last.toUpperCase()}`, `${b.first} ${a.last.toUpperCase()}`]
}

const nonEmpty = z.string().trim().min(1)
const person = z.object({ first: nonEmpty, last: nonEmpty })

const schema: z.ZodType<SwapFaceContent> = z.object({
  personA: person,
  personB: person,
  swappedNames: z.tuple([nonEmpty, nonEmpty]),
  swapImages: z.array(nonEmpty).min(1).max(2),
  originalImages: z.tuple([nonEmpty, nonEmpty]),
  note: z.string().optional(),
})

export const swapFace: FormatDef<SwapFaceContent> = {
  id: 'swap-face',
  label: 'Swap Face',
  schema,
  steps: 3,
  speed: {
    openStep: 0,
    revealStep: 1,
    acceptedAnswers: (c) => [...c.swappedNames],
    // Orthographe exacte (l'animateur peut toujours valider à la main depuis la télécommande) ; « NOM Prénom » accepté.
    anyOrder: true,
  },
  // Allow-list explicite par étape : ne jamais étaler `content`.
  publicView(c, step) {
    const view: Record<string, unknown> = { swapImages: [...c.swapImages] }
    if (step >= 1) view.swappedNames = [...c.swappedNames]
    if (step >= 2) {
      view.originalImages = [...c.originalImages]
      view.realNames = [`${c.personA.first} ${c.personA.last}`, `${c.personB.first} ${c.personB.last}`]
    }
    return view
  },
  hostView: (c) => ({ answer: c.swappedNames.join(' / '), notes: c.note }),
  summary: (c) => c.swappedNames.join(' / '),
}
