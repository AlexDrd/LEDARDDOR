/**
 * Décalage d'horloge serveur - client : les échéances (deadline) sont en heure serveur,
 * un téléphone ou une télé mal réglés afficheraient sinon un compte à rebours faux.
 */
export function clockOffset(serverNow: number | undefined, clientNow: number): number {
  return typeof serverNow === 'number' && Number.isFinite(serverNow) ? serverNow - clientNow : 0
}

let offset = 0

/** À appeler à la réception de chaque instantané récupéré. */
export function syncServerClock(serverNow: number | undefined): void {
  if (typeof serverNow === 'number' && Number.isFinite(serverNow)) offset = clockOffset(serverNow, Date.now())
}

/** Heure serveur estimée (ms). */
export function serverTime(): number {
  return Date.now() + offset
}
