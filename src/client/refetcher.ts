import { mergeSnapshot, type PublicSnapshot } from '@/engine/snapshot'

/**
 * Relance fetch à la demande : au plus une requête en vol et une seule en attente.
 * Seuls les résultats récupérés sont fusionnés (version la plus haute gagne).
 */
export function createRefetcher<T extends PublicSnapshot>(
  fetchSnapshot: () => Promise<T>,
  onSnapshot: (merge: (prev: T | null) => T) => void,
): { trigger(): void } {
  let inFlight = false
  let queued = false
  const run = () => {
    inFlight = true
    fetchSnapshot().then(
      (s) => onSnapshot((prev) => mergeSnapshot(prev, s)),
      () => undefined,
    ).finally(() => {
      inFlight = false
      if (queued) {
        queued = false
        run()
      }
    })
  }
  return {
    trigger() {
      if (inFlight) queued = true
      else run()
    },
  }
}
