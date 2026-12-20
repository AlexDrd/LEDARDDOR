import { z } from 'zod'
import { normalizeAnswer } from '@/lib/matching'
import type { FormatDef } from '../types'

/**
 * `aliases` : autres façons de nommer la personne, acceptées dans les réponses (« Maïté », « Marie-Thérèse Ordonez »).
 */
export interface Person { first: string; last: string; aliases?: string[] }
export interface SwapFaceContent {
  personA: Person
  personB: Person
  swappedNames: [string, string]
  swapImages: string[] // 1 ou 2 chemins de stockage
  originalImages: [string, string] // photo de A, photo de B
  note?: string
}

/** Nom servant dans l'échange : le nom, ou le seul nom d'une personne qui n'en a qu'un (« Jean MAÏTÉ »). */
const swapLast = (p: Person) => p.last.trim() || p.first.trim()
/** Nom complet affiché : « Maïté » seule, sans espace en trop. */
export const fullName = (p: Person) => `${p.first} ${p.last}`.trim()

export function deriveSwappedNames(a: Person, b: Person): [string, string] {
  return [`${a.first} ${swapLast(b).toUpperCase()}`, `${b.first} ${swapLast(a).toUpperCase()}`]
}

/**
 * Noms inversés à garder figés quand on rouvre une question : seulement ceux corrigés à la main (différents du calcul).
 * Les autres (null) suivent les personnes : changer « Maïté » recalcule « Olivier MAÏTÉ ».
 * Un nom incomplet de l'ancien calcul (« Olivier » sans nom, personne d'un seul nom) n'est pas figé non plus.
 */
export function frozenNames(c: Pick<SwapFaceContent, 'personA' | 'personB' | 'swappedNames'>): [string | null, string | null] {
  const derived = deriveSwappedNames(c.personA, c.personB)
  const old = [`${c.personA.first} ${c.personB.last.toUpperCase()}`, `${c.personB.first} ${c.personA.last.toUpperCase()}`]
  const keep = (i: 0 | 1) => {
    const n = c.swappedNames[i].trim()
    return n === derived[i] || n === old[i].trim() ? null : c.swappedNames[i]
  }
  return [keep(0), keep(1)]
}

/**
 * Variantes d'une partie (`first` : prénom, `last` : nom) : la partie, puis pour chaque variante le premier mot
 * (prénom) ou la suite (nom) d'une variante de plusieurs mots, et la variante entière (« Maïté », « La Maïté »).
 * `whole: false` écarte la variante entière de plusieurs mots (« Marie-Thérèse Ordonez DUJARDIN » : accepté, pas affiché).
 */
function parts(p: Person, part: 'first' | 'last', whole: boolean): string[] {
  return [part === 'first' ? p.first : swapLast(p), ...(p.aliases ?? []).flatMap((a) => {
    const w = a.trim().split(/\s+/)
    if (w.length === 1) return [w[0]]
    const piece = part === 'first' ? w[0] : w.slice(1).join(' ')
    return whole ? [piece, w.join(' ')] : [piece]
  })]
}

function combine(c: Pick<SwapFaceContent, 'personA' | 'personB' | 'swappedNames'>, whole: boolean): string[] {
  const combos = (x: Person, y: Person) => parts(x, 'first', whole).flatMap((f) => parts(y, 'last', whole).map((l) => `${f} ${l.toUpperCase()}`))
  const seen = new Set<string>()
  return [...c.swappedNames, ...combos(c.personA, c.personB), ...combos(c.personB, c.personA)]
    .filter((t) => { const k = normalizeAnswer(t); return k && !seen.has(k) ? (seen.add(k), true) : false })
}

/**
 * Réponses acceptées : les noms inversés (même corrigés à la main), puis toutes les combinaisons avec les variantes
 * de chaque personne (prénom de A ou variante × nom de B ou variante, et l'inverse), sans doublon.
 */
export const swapAnswers = (c: Pick<SwapFaceContent, 'personA' | 'personB' | 'swappedNames'>) => combine(c, true)
/** Les mêmes, sous leurs formes naturelles seulement : ce qu'on montre à l'animateur et dans l'éditeur. */
export const shownAnswers = (c: Pick<SwapFaceContent, 'personA' | 'personB' | 'swappedNames'>) => combine(c, false)

const nonEmpty = z.string().trim().min(1)
// Le nom est facultatif : une personne connue sous un seul nom (Maïté, Madonna).
const person = z.object({ first: nonEmpty, last: z.string().trim(), aliases: z.array(z.string().trim().min(1).max(80)).max(10).optional() })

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
    acceptedAnswers: swapAnswers,
    // Orthographe exacte (l'animateur peut toujours valider à la main depuis la télécommande) ; « NOM Prénom » accepté.
    anyOrder: true,
    // Singe choqué : une mauvaise réponse sur deux, même coup sur coup.
    wrongGapMs: 0,
  },
  // Allow-list explicite par étape : ne jamais étaler `content`.
  publicView(c, step) {
    const view: Record<string, unknown> = { swapImages: [...c.swapImages] }
    if (step >= 1) view.swappedNames = [...c.swappedNames]
    if (step >= 2) {
      view.originalImages = [...c.originalImages]
      view.realNames = [fullName(c.personA), fullName(c.personB)]
    }
    return view
  },
  hostView: (c) => {
    // Les variantes acceptées (Maïté…) s'affichent pour l'animateur, sous la réponse.
    const main = new Set(c.swappedNames.map(normalizeAnswer))
    const others = shownAnswers(c).filter((t) => !main.has(normalizeAnswer(t)))
    const also = others.length ? `Aussi accepté : ${others.join(' · ')}` : ''
    const notes = [also, c.note].filter(Boolean).join('\n')
    return { answer: c.swappedNames.join(' / '), ...(notes ? { notes } : {}) }
  },
  summary: (c) => c.swappedNames.join(' / '),
}
