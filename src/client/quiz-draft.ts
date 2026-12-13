import type { ItemKind } from '@/engine/types'

/** Élément de quiz tel que l'éditeur le manipule. */
export interface DraftItem { kind: ItemKind; questionId?: string; label?: string }

/** Au-delà, un brouillon oublié n'est plus repris (on retombe sur le quiz enregistré). */
export const DRAFT_TTL_MS = 2 * 60 * 60 * 1000

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const key = (quizId: string) => `ledarddor:quiz-draft:${quizId}`

/**
 * Éditeur de quiz : garde les modifications non enregistrées le temps d'aller modifier une question
 * (sessionStorage, propre à l'onglet). `take` les rend une seule fois puis les efface.
 */
export function saveQuizDraft(store: Store, quizId: string, items: DraftItem[], now = Date.now()): void {
  try {
    store.setItem(key(quizId), JSON.stringify({ at: now, items }))
  } catch {
    // Stockage plein ou interdit : on part quand même, sans brouillon.
  }
}

export function takeQuizDraft(store: Store, quizId: string, now = Date.now()): DraftItem[] | null {
  let raw: string | null = null
  try {
    raw = store.getItem(key(quizId))
    store.removeItem(key(quizId))
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const d = JSON.parse(raw) as { at?: unknown; items?: unknown }
    if (typeof d.at !== 'number' || now - d.at > DRAFT_TTL_MS || !Array.isArray(d.items)) return null
    const ok = d.items.every((it: unknown) => !!it && typeof it === 'object' && typeof (it as DraftItem).kind === 'string')
    return ok ? (d.items as DraftItem[]) : null
  } catch {
    return null
  }
}

export function clearQuizDraft(store: Store, quizId: string): void {
  try { store.removeItem(key(quizId)) } catch { /* rien à effacer */ }
}

/** Lien de retour accepté après l'enregistrement d'une question : l'éditeur d'un quiz, rien d'autre. */
export function safeReturnTo(value: string | undefined | null): string | undefined {
  return value && /^\/atelier\/quiz\/[0-9a-f-]{36}$/i.test(value) ? value : undefined
}

/**
 * Où aller après l'enregistrement d'une question : le quiz d'où l'on vient (avec `?ajout=` pour une question
 * créée depuis le quiz, qu'il ajoute à la fin), sinon la page du thème.
 */
export function afterSavePath(o: { returnTo?: string; themeId: string; savedId: string; created: boolean }): string {
  if (!o.returnTo) return `/atelier/themes/${o.themeId}`
  return o.created ? `${o.returnTo}?ajout=${encodeURIComponent(o.savedId)}` : o.returnTo
}
