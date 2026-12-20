import type { HostAttempt, HostSnapshot } from '@/engine/snapshot'
import type { PublicItemView } from '@/formats/types'
import { getFormat } from '@/formats/registry'

/** « 3/12 · Swap Face · étape 1/3 » (ou libellé de phase hors jeu). */
export function headerLabel(s: HostSnapshot): string {
  if (s.phase === 'lobby') return 'Salon d\u2019attente'
  if (s.phase === 'ended') return s.closed ? 'Partie fermée' : 'Partie terminée'
  const cur = s.current
  if (!cur) return ''
  const name = cur.view
    ? getFormat(cur.view.format).label
    : cur.kind === 'intro' && cur.intro?.board ? `Tableau ${cur.intro.format === 'drapeaux' ? 'de drapeaux' : `· ${getFormat(cur.intro.format).label}`} ${cur.intro.board.number}/${cur.intro.board.count} (vide)`
    : cur.kind === 'intro' ? `Annonce du jeu · ${cur.label ?? ''}` : (cur.label ?? (cur.kind === 'scores' ? 'Scores' : 'Titre'))
  const parts = [`${s.position}/${s.total}`, name]
  if (cur.kind === 'question') parts.push(`étape ${cur.step + 1}/${cur.steps}`)
  return parts.join(' · ')
}

/** Les plus récentes en haut (sans modifier le tableau d'origine). */
export function newestFirst(attempts: HostAttempt[]): HostAttempt[] {
  return [...attempts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

/** Manche équipe : la tentative la plus récente de chaque équipe (plus récentes d'abord). */
export function latestPerTeam(attempts: HostAttempt[]): HostAttempt[] {
  const seen = new Set<string>()
  return newestFirst(attempts).filter((a) => {
    if (seen.has(a.teamId)) return false
    seen.add(a.teamId)
    return true
  })
}

/** Libellé d'un vote : Classement → noms des éléments dans l'ordre envoyé (« A › B › C ») ; sinon le texte tel quel. */
export function formatVote(view: PublicItemView | undefined, text: string): string {
  if (view?.format !== 'classement') return text
  const items = (view.data as { items?: { id: string; name: string }[] }).items ?? []
  const names = new Map(items.map((i) => [i.id, i.name]))
  const order = text.split(',').map((s) => s.trim())
  return order.every((id) => names.has(id)) ? order.map((id) => names.get(id)).join(' › ') : text
}

export interface Controls {
  canStart: boolean
  canPrev: boolean
  canNext: boolean
  canToggleScores: boolean
  canEnd: boolean
  canAdjust: boolean
}

export function controlsFor(s: HostSnapshot): Controls {
  const playing = s.phase === 'playing'
  return {
    canStart: s.phase === 'lobby',
    canPrev: playing && !(s.position <= 1 && (s.current?.step ?? 0) === 0),
    canNext: playing,
    canToggleScores: playing,
    canEnd: playing,
    canAdjust: s.phase !== 'lobby',
  }
}

/** Ce que fera « Suivant » : étape suivante, élément suivant, ou fin de la partie. null hors jeu. */
export function nextHint(s: HostSnapshot): { text: string; endsGame: boolean; timer?: true } | null {
  const cur = s.current
  if (s.phase !== 'playing' || !cur) return null
  if (s.nextTimer) return { text: `⏱ Lance le chrono · ${s.nextTimer} s`, endsGame: false, timer: true }
  if (cur.programme && cur.programme.shown.length < cur.programme.total) return { text: `Présenter le jeu ${cur.programme.shown.length + 1}/${cur.programme.total}`, endsGame: false }
  if (s.nextWheel) return { text: 'Présenter la roue des jokers', endsGame: false }
  if (cur.intro?.surprise && cur.step === 0) return { text: `Dévoiler le jeu : ${getFormat(cur.intro.format).label}`, endsGame: false }
  if (cur.step < cur.steps - 1) return { text: `Étape ${cur.step + 2}/${cur.steps}`, endsGame: false }
  if (s.position >= s.total) return { text: 'Fin de la partie', endsGame: true }
  return { text: s.nextLabel ?? 'Élément suivant', endsGame: false }
}

/** « x/n équipes ont voté » pendant un vote d'équipe non révélé ; null sinon. */
export function voteProgress(s: HostSnapshot): string | null {
  const team = s.current?.round?.team
  if (!team || team.results !== null) return null
  const voted = s.teams.filter((t) => team.answered.includes(t.id)).length
  return `${voted}/${s.teams.length} équipes ont voté`
}

/** « Valider » : tentative refusée, tant que la manche est ouverte. */
export function canAccept(attempt: HostAttempt, s: HostSnapshot): boolean {
  return !attempt.accepted && s.current?.round?.status === 'open' && !s.current.round.team && !s.current.round.turn && !s.current.round.duel
}
