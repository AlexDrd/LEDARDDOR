/**
 * Diffusion de l'écran de la soirée sur une télé depuis le téléphone (Presentation API de Chrome :
 * Chromecast, Google TV, télé avec Chromecast intégré). Le téléphone garde la télécommande.
 */

/** Adresse diffusée : l'écran de la soirée, lancé sans clic (une Chromecast n'a pas de souris). */
export function castUrl(origin: string, code: string): string {
  return `${origin}/ecran/${encodeURIComponent(code)}?cast=1`
}

export type CastFailure = 'cancelled' | 'no-device' | 'failed'

/** Nom d'erreur de `PresentationRequest.start()` → ce qu'on dit à l'organisateur. */
export function castOutcome(errorName: string): CastFailure {
  if (errorName === 'NotAllowedError' || errorName === 'AbortError') return 'cancelled'
  if (errorName === 'NotFoundError') return 'no-device'
  return 'failed'
}

/** Page /tv : basculer vers la soirée la plus récente seulement si elle diffère de celle affichée (jamais vers « rien »). */
export function shouldSwitch(latest: string | null, shown: string | null): boolean {
  return latest !== null && latest !== shown
}

// --- Connexion en cours, partagée par tous les boutons (elle survit au changement de page ou de phase). ---

interface Connection {
  state: string
  terminate(): void
  addEventListener(type: 'close' | 'terminate', listener: () => void): void
}
type RequestCtor = new (urls: string[]) => { start(): Promise<Connection> }

function requestCtor(): RequestCtor | null {
  const ctor = (globalThis as { PresentationRequest?: RequestCtor }).PresentationRequest
  return typeof ctor === 'function' ? ctor : null
}

/** Le navigateur sait diffuser (Chrome sur Android ou ordinateur ; pas Safari ni Firefox). */
export function castSupported(): boolean {
  return requestCtor() !== null
}

let connection: Connection | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function subscribeCast(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function isCasting(): boolean {
  return connection !== null
}

/** Ouvre le choix de la télé puis y diffuse `url`. Résultat : null si c'est parti, sinon la raison. */
export async function startCast(url: string): Promise<CastFailure | null> {
  const Ctor = requestCtor()
  if (!Ctor) return 'no-device'
  try {
    const c = await new Ctor([url]).start()
    connection = c
    const end = () => {
      if (connection === c) { connection = null; notify() }
    }
    c.addEventListener('close', end)
    c.addEventListener('terminate', end)
    notify()
    return null
  } catch (e) {
    // DOMException : on lit son nom sans supposer sa chaîne de prototypes.
    const name = typeof e === 'object' && e !== null && 'name' in e ? String((e as { name: unknown }).name) : ''
    return castOutcome(name)
  }
}

export function stopCast(): void {
  const c = connection
  connection = null
  notify()
  try { c?.terminate() } catch { /* déjà fermée */ }
}
