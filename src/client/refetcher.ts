import { mergeSnapshot, type PublicSnapshot } from '@/engine/snapshot'

export interface RefetcherOptions {
  /** Faux : l'erreur est permanente, ne pas réessayer (ex. « Partie introuvable »). */
  shouldRetry?: (err: unknown) => boolean
  baseDelayMs?: number
  maxDelayMs?: number
}

/**
 * Relance fetch à la demande : au plus une requête en vol et une seule en attente.
 * Seuls les résultats récupérés sont fusionnés (version la plus haute gagne).
 * Après une erreur, nouvel essai avec délai croissant (1 s, 2 s, 4 s… plafonné) jusqu'au succès.
 */
export function createRefetcher<T extends PublicSnapshot>(
  fetchSnapshot: () => Promise<T>,
  onSnapshot: (merge: (prev: T | null) => T) => void,
  opts: RefetcherOptions = {},
): { trigger(): void; dispose(): void } {
  const { shouldRetry = () => true, baseDelayMs = 1000, maxDelayMs = 10000 } = opts
  let inFlight = false
  let queued = false
  let disposed = false
  let failures = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  const run = () => {
    inFlight = true
    fetchSnapshot()
      .then(
        (s) => {
          failures = 0
          if (!disposed) onSnapshot((prev) => mergeSnapshot(prev, s))
        },
        (err) => {
          if (disposed || !shouldRetry(err)) {
            failures = 0
            return
          }
          const delay = Math.min(baseDelayMs * 2 ** failures, maxDelayMs)
          failures++
          timer = setTimeout(() => {
            timer = null
            trigger()
          }, delay)
        },
      )
      .finally(() => {
        inFlight = false
        if (queued && !disposed) {
          queued = false
          if (timer) {
            clearTimeout(timer)
            timer = null
          }
          run()
        }
      })
  }
  const trigger = () => {
    if (disposed) return
    if (inFlight) queued = true
    else {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      run()
    }
  }
  return {
    trigger,
    dispose() {
      disposed = true
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}
