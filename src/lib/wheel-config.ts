import { z } from 'zod'
import { DEFAULT_WHEEL, WHEEL_KEEPS, WHEEL_TEXT_FIELDS, wheelSegments, type WheelConfig, type WheelTextKey } from './wheel'

/** Limites de l'éditeur, choisies pour que tout tienne sur la télé. */
export const WHEEL_LIMITS = { title: 30, label: 32, detail: 48, emoji: 16, text: 60, button: 24, cases: 16, count: 4, segments: 24, points: 50, spins: 10, minSeconds: 3, maxSeconds: 15 } as const

/** Identifiant d'une case : il nomme aussi ses fichiers (`roue-<id>`, `son-<id>`). */
export const CASE_ID = /^[a-z0-9][a-z0-9-]{0,23}$/

const L = WHEEL_LIMITS
const points = (min: number) => z.number('Nombre de points attendu.').int('Nombre de points entier attendu.').min(min, `Points : ${L.points} au plus.`).max(L.points, `Points : ${L.points} au plus.`)
const Effect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('points'), points: points(-L.points).refine((v) => v !== 0, 'Mets un nombre de points différent de 0 (ou choisis « Rien d’automatique »).') }),
  z.object({ kind: z.literal('steal'), points: points(1) }),
  z.object({ kind: z.literal('respin') }),
  z.object({ kind: z.literal('note'), keep: z.enum(WHEEL_KEEPS).nullable().optional() }),
])
const Case = z.object({
  id: z.string().regex(CASE_ID),
  label: z.string().trim().min(1, 'Il manque le nom.').max(L.label, `Nom trop long (${L.label} caractères au plus).`),
  emoji: z.string().trim().min(1, 'Il manque l’emoji (il remplace l’image tant qu’il n’y en a pas).').max(L.emoji, 'Un seul emoji, s’il te plaît.'),
  detail: z.string().trim().max(L.detail, `Explication trop longue (${L.detail} caractères au plus).`),
  tone: z.enum(['bonus', 'neutral', 'malus']),
  effect: Effect,
  count: z.number().int().min(1).max(L.count),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
})
const text = (f: (typeof WHEEL_TEXT_FIELDS)[number]) => {
  const required = 'required' in f
  const max = required ? L.button : L.text
  const base = z.string().trim().max(max, `« ${f.label} » : ${max} caractères au plus.`)
  // Un texte ajouté après l'enregistrement prend sa valeur d'origine.
  return (required ? base.min(1, `« ${f.label} » ne peut pas être vide.`) : base).default(f.value)
}
const Config = z.object({
  title: z.string().trim().max(L.title, `Titre trop long (${L.title} caractères au plus).`),
  spins: z.number().int().min(1).max(L.spins),
  seconds: z.number().min(L.minSeconds).max(L.maxSeconds),
  removeDrawn: z.boolean(),
  oneEach: z.boolean().default(true),
  secret: z.boolean().default(true),
  texts: z.object(Object.fromEntries(WHEEL_TEXT_FIELDS.map((f) => [f.key, text(f)])) as Record<WheelTextKey, ReturnType<typeof text>>),
  cases: z.array(Case).max(L.cases, `${L.cases} cases différentes au plus.`),
}).superRefine((c, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message, path: [] })
  const n = wheelSegments(c).length
  if (n < 2) fail('Il faut au moins 2 cases sur la roue.')
  if (n > L.segments) fail(`Trop de cases sur la roue : ${n}, pour ${L.segments} au plus (exemplaires compris).`)
  if (c.cases.length > 0 && c.cases.every((x) => x.effect.kind === 'respin')) fail('Il faut au moins une case qui ne relance pas la roue.')
  if (new Set(c.cases.map((x) => x.id)).size !== c.cases.length) fail('Deux cases ont le même identifiant.')
})

export type WheelCheck = { ok: true; config: WheelConfig } | { ok: false; error: string }

/** Vérifie une configuration ; l'erreur, en clair, dit quelle case corriger. */
export function checkWheelConfig(value: unknown): WheelCheck {
  const r = Config.safeParse(value)
  if (r.success) return { ok: true, config: r.data }
  const issue = r.error.issues[0]
  const [root, i] = issue.path
  if (root !== 'cases' || typeof i !== 'number') return { ok: false, error: issue.message }
  const label = (value as { cases?: { label?: unknown }[] }).cases?.[i]?.label
  return { ok: false, error: `Case ${i + 1}${typeof label === 'string' && label.trim() ? ` (${label.trim()})` : ''} : ${issue.message}` }
}

export const isDefaultWheel = (c: WheelConfig): boolean => JSON.stringify(c) === JSON.stringify(DEFAULT_WHEEL)
