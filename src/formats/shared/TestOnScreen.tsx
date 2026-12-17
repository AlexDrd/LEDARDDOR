'use client'

import { PREVIEW_DRAFT_KEY, PREVIEW_WINDOW } from '@/client/preview-controls'
import type { FormatId } from '../types'

/**
 * Ouvre l'aperçu télé de la question telle qu'elle est dans le formulaire (même non enregistrée),
 * dans un onglet à part : l'écran de la soirée, étape par étape, sans créer de quiz.
 */
export function TestOnScreen({ format, content, points }: { format: FormatId; content: unknown; points: string }) {
  function open() {
    const n = Number(points.trim())
    const draft = { format, content, ...(points.trim() !== '' && Number.isInteger(n) && n >= 0 ? { points: n } : {}) }
    localStorage.setItem(PREVIEW_DRAFT_KEY, JSON.stringify(draft))
    window.open('/atelier/apercu', PREVIEW_WINDOW)
  }
  return (
    <button type="button" onClick={open}
      className="self-start rounded-2xl border border-gold/60 px-4 py-2 text-gold-light hover:bg-gold/10">
      ▶ Tester à l&apos;écran
    </button>
  )
}
