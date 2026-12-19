import type { WheelConfig } from '@/lib/wheel'
import { checkWheelConfig } from '@/lib/wheel-config'

/** Ce que l'éditeur de la roue montre dans son cadre d'essai (une autre page, prévenue par le stockage du navigateur). */
export interface WheelPreviewState {
  config: WheelConfig
  view: 'tv' | 'phone'
  /** Change quand une image ou un son vient d'être remplacé : à recharger. */
  media: number
  /** Essai demandé : `case` précise (ou au hasard) ; `n` change à chaque essai. */
  run?: { n: number; case?: string }
  /** « Rejouer le son » de l'essai en cours : change à chaque demande. */
  replay?: number
}

export const WHEEL_PREVIEW_KEY = 'ledarddor:roue:essai'
/** Modifications pas encore enregistrées, retrouvées si la page est quittée. */
export const WHEEL_DRAFT_KEY = 'ledarddor:roue:brouillon'

export function parseWheelPreview(raw: string | null): WheelPreviewState | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as WheelPreviewState
    const check = checkWheelConfig(v.config)
    if (!check.ok) return null
    return { config: check.config, view: v.view === 'phone' ? 'phone' : 'tv', media: Number(v.media) || 0, ...(v.run ? { run: v.run } : {}), ...(v.replay ? { replay: Number(v.replay) || 0 } : {}) }
  } catch {
    return null
  }
}

export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Stockage plein ou interdit : l'essai et le brouillon manquent, l'enregistrement marche quand même.
  }
}
