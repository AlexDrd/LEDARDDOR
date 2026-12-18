let ctx: AudioContext | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Suivi de l'autorisation du son (pour l'indice « un clic active le son »). */
export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const soundBlocked = (): boolean => ctx !== null && ctx.state !== 'running'

/** Crée (une seule fois) et reprend l'AudioContext ; à appeler depuis un clic. Le contexte reste référencé ici. */
export function unlockAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (Ctx) {
        ctx = new Ctx()
        ctx.addEventListener('statechange', notify)
        notify()
      }
    }
    void ctx?.resume()
  } catch (e) {
    console.warn('Audio indisponible', e)
  }
  return ctx
}

export const getAudioContext = (): AudioContext | null => ctx
