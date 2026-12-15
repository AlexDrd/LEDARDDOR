/** Fonctions pures de l'ordre affiché sur le téléphone (format Classement). */

/** Ordre envoyé et pas encore reflété par l'instantané. `base` : réponse d'équipe connue à la résolution. */
export interface PendingOrder { text: string; resolved: boolean; base: string | null }

/** Déplace l'élément d'un rang vers le haut (-1) ou le bas (+1) ; sans effet aux bornes. Ne modifie pas l'entrée. */
export function moveItem(order: string[], index: number, delta: -1 | 1): string[] {
  const to = index + delta
  if (index < 0 || index >= order.length || to < 0 || to >= order.length) return [...order]
  const next = [...order]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

/** Glisser-déposer : sort l'élément du rang `from` et le pose au rang `to`. Indices hors bornes : ordre inchangé. */
export function moveTo(order: string[], from: number, to: number): string[] {
  const next = [...order]
  if (from < 0 || from >= order.length || to < 0 || to >= order.length) return next
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * Rang visé pendant un glisser : autant que de lignes (autres que celle tenue, au rang `from`)
 * dont le milieu est au-dessus du doigt. `centers` : milieux des lignes, de haut en bas, dans le même repère que `y`.
 */
export function dropIndex(centers: number[], from: number, y: number): number {
  return centers.filter((c, i) => i !== from && c < y).length
}

function isPermutation(order: string[], ids: string[]): boolean {
  return order.length === ids.length && new Set(order).size === ids.length && order.every((id) => ids.includes(id))
}

/**
 * Ordre à afficher : l'ordre local (déplacement non envoyé ou en vol) l'emporte, sinon la réponse d'équipe,
 * sinon l'ordre mélangé `ids`. Un ordre invalide ou périmé (ids différents) est ignoré.
 */
export function displayedOrder(ids: string[], myTeamAnswer: string | null, local: string[] | null): string[] {
  if (local && isPermutation(local, ids)) return local
  if (myTeamAnswer) {
    const order = myTeamAnswer.split(',').map((s) => s.trim())
    if (isPermutation(order, ids)) return order
  }
  return ids
}

/** Vrai quand l'état « envoi en cours » doit retomber : envoi résolu ET instantané qui confirme l'ordre ou qui a changé depuis. */
export function orderSettled(p: PendingOrder, myTeamAnswer: string | null): boolean {
  return p.resolved && (myTeamAnswer === p.text || myTeamAnswer !== p.base)
}

/**
 * Prochain envoi : un seul envoi à la fois. Rien tant qu'un envoi est en vol ; ensuite l'ordre en attente
 * (le plus récent), sauf s'il est identique à ce qui vient d'être envoyé, ou à `confirmed` : la réponse d'équipe
 * de l'instantané quand aucun envoi n'attend sa confirmation (null sinon, l'instantané pouvant être périmé).
 */
export function nextSend(inFlight: boolean, queued: string | null, lastSent: string | null, confirmed: string | null = null): string | null {
  if (inFlight || queued === null || queued === lastSent || queued === confirmed) return null
  return queued
}
