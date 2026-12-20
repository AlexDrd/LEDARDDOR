import { z } from 'zod'

const text = z.string().trim().min(1)

export const NameInput = text.max(100)
export const IdInput = z.uuid()
export const SaveQuestionInput = z.object({
  id: IdInput.optional(),
  themeId: IdInput,
  format: z.enum(['swap-face', 'drapeaux', 'comparaison', 'classement', 'juste-prix', 'duel', 'raciste', 'crossfit']),
  content: z.unknown(),
  points: z.number().int().min(0).max(1000),
})
export const QuizItemsInput = z.array(z.object({
  kind: z.enum(['question', 'scores', 'title']),
  questionId: IdInput.optional(),
  label: z.string().max(200).optional(),
}).refine((i) => i.kind !== 'question' || i.questionId, { message: 'question manquante' })).max(500)

export class InputError extends Error {}

/** Valide une entrée d'action ; lève InputError avec un message français. */
export function parseInput<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const r = schema.safeParse(value)
  if (!r.success) throw new InputError(`${what} : valeur invalide (${r.error.issues.map((i) => i.path.join('.') || 'valeur').join(', ')}).`)
  return r.data
}
