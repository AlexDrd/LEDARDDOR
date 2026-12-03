let ctx: AudioContext | null = null

/** Crée (une seule fois) et reprend l'AudioContext ; à appeler depuis un clic. Le contexte reste référencé ici. */
export function unlockAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (Ctx) ctx = new Ctx()
    }
    void ctx?.resume()
  } catch (e) {
    console.warn('Audio indisponible', e)
  }
  return ctx
}

export const getAudioContext = (): AudioContext | null => ctx
