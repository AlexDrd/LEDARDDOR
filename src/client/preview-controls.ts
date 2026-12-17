import { isFormatId } from '@/formats/registry'
import type { FormatId } from '@/formats/types'
import type { PreviewAction, PreviewResult } from '@/server/preview'

/** Question à tester à l'écran, passée de l'éditeur à l'onglet d'aperçu. */
export interface PreviewDraft { format: FormatId; content: unknown; points?: number }

export const PREVIEW_DRAFT_KEY = 'ledarddor:apercu'
/** Nom de l'onglet d'aperçu : un nouveau clic recharge le même onglet au lieu d'en ouvrir un autre. */
export const PREVIEW_WINDOW = 'apercu-tele'

export function parsePreviewDraft(raw: string | null): PreviewDraft | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as { format?: unknown; content?: unknown; points?: unknown }
    if (!isFormatId(v.format) || v.content === undefined) return null
    const points = typeof v.points === 'number' && Number.isInteger(v.points) && v.points >= 0 ? v.points : undefined
    return { format: v.format, content: v.content, ...(points !== undefined ? { points } : {}) }
  } catch {
    return null
  }
}

export interface PreviewButton { label: string; action: PreviewAction }

/** Simulations proposées pour l'instant affiché (réponses d'équipes, jugements de l'animateur…). */
export function simulationButtons(r: PreviewResult): PreviewButton[] {
  const teams = r.snapshot.teams
  const out: PreviewButton[] = []
  if (r.can.win) out.push(...teams.map((t, i) => ({ label: `${t.name} trouve`, action: { type: 'win', team: i } as const })))
  if (r.can.teamAnswers) out.push({ label: 'Les équipes répondent', action: { type: 'teamAnswers' } })
  if (r.can.guess) out.push({ label: 'Proposer un prix', action: { type: 'guess' } })
  const duel = r.duel
  const exhausted = r.snapshot.current?.round?.duel?.exhausted === true
  if (r.can.duel && duel && exhausted && duel.kind !== 'faces') {
    out.push({ label: duel.kind === 'race' ? 'Calcul décisif' : 'Ajouter 5 mots', action: { type: 'duelAdd' } })
  } else if (r.can.duel && duel) {
    if (duel.kind === 'faces') {
      for (const f of duel.faces ?? []) if (!f.cited) out.push({ label: `${f.name} trouvé`, action: { type: 'duel', ok: true, face: f.index } })
      out.push({ label: 'Raté', action: { type: 'duel', ok: false } })
    } else if (duel.kind === 'list') {
      out.push({ label: 'Bien écrit', action: { type: 'duel', ok: true } }, { label: 'Raté', action: { type: 'duel', ok: false } })
    } else {
      out.push(...teams.map((t, i) => ({ label: `${t.name} trouve`, action: { type: 'duel', ok: true, team: i } as const })))
      out.push({ label: 'Personne', action: { type: 'duel', ok: false } })
    }
  }
  if (r.can.duel && duel && duel.expected > 0) out.push({ label: 'Annuler le dernier', action: { type: 'duelUndo' } })
  return out
}
