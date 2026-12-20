import { normalizeAnswer } from '@/lib/matching'
import { SURPRISE_THEME, isSurprise } from './intros'
import type { FormatDef, FormatId } from './types'
import { swapFace } from './swap-face/definition'
import { drapeaux } from './drapeaux/definition'
import { comparaison } from './comparaison/definition'
import { classement } from './classement/definition'
import { justePrix } from './juste-prix/definition'
import { duel } from './duel/definition'
import { raciste } from './raciste/definition'
import { crossfit } from './crossfit/definition'

// Cast : FormatDef<C> est invariant en C ; le type reste sûr à la définition.
export const FORMATS: FormatDef<unknown>[] = [
  swapFace as unknown as FormatDef<unknown>,
  drapeaux as unknown as FormatDef<unknown>,
  comparaison as unknown as FormatDef<unknown>,
  classement as unknown as FormatDef<unknown>,
  justePrix as unknown as FormatDef<unknown>,
  duel as unknown as FormatDef<unknown>,
  raciste as unknown as FormatDef<unknown>,
  crossfit as unknown as FormatDef<unknown>,
]

export const FORMAT_IDS: readonly FormatId[] = FORMATS.map((f) => f.id)

export function isFormatId(v: unknown): v is FormatId {
  return typeof v === 'string' && (FORMAT_IDS as readonly string[]).includes(v)
}

export function getFormat(id: FormatId): FormatDef<unknown> {
  const f = FORMATS.find((x) => x.id === id)
  if (!f) throw new Error(`Format inconnu : ${id}`)
  return f
}

/** Nombre d'étapes d'une question (fixe ou dépendant du contenu). */
export function resolveSteps(f: FormatDef<unknown>, content: unknown): number {
  return typeof f.steps === 'function' ? f.steps(content) : f.steps
}

/** Libellé court d'une question pour les listes (« Format : résumé ») ; « Question » si illisible. */
/** Résumé d'une question sans le nom du jeu (« Turquie », « Han Ying (Allemagne) »). */
export function questionSummary(q: { format: string; content: unknown }): string {
  if (!isFormatId(q.format)) return 'Question'
  try {
    return getFormat(q.format).summary(q.content)
  } catch {
    return 'Question'
  }
}

export function questionLabel(q: { format: string; content: unknown }): string {
  if (!isFormatId(q.format)) return 'Question'
  try {
    const f = getFormat(q.format)
    return `${f.label} : ${f.summary(q.content)}`
  } catch {
    return 'Question'
  }
}

export type ContentValidation = { ok: true } | { ok: false; errors: string[] }

/** Valide le contenu d'une question avec le schéma de son format ; messages lisibles (chemin : message). */
export function validateQuestionContent(format: FormatId, content: unknown): ContentValidation {
  const r = getFormat(format).schema.safeParse(content)
  if (r.success) return { ok: true }
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.') || 'contenu'} : ${i.message}`) }
}

const plainName = (s: string) => normalizeAnswer(s).replace(/s$/, '')

/**
 * Thème réservé à un jeu : son nom est celui du jeu (« Juste prix », « Classements »…, sans tenir compte
 * des accents, de la casse ni d'un « s » final). L'identifiant compte aussi : un jeu rebaptisé garde son thème. On n'y propose alors que ce type de question.
 */
export function themeFormat(themeName: string): FormatDef<unknown> | null {
  const name = plainName(themeName)
  return FORMATS.find((f) => plainName(f.label) === name || plainName(f.id) === name) ?? null
}

/** Jeux qu'on peut créer dans ce thème : celui dont il porte le nom, ceux de la catégorie surprise, sinon tous (null). */
export function themeFormats(themeName: string): FormatDef<unknown>[] | null {
  if (plainName(themeName) === plainName(SURPRISE_THEME)) return FORMATS.filter((f) => isSurprise(f.id))
  const only = themeFormat(themeName)
  return only ? [only] : null
}
