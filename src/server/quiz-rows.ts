import { getFormat } from '@/formats/registry'
import { introText } from '@/formats/intros'
import type { GameIntro, QuizItemRow } from './store'

/** Taille d'une page de drapeaux à l'écran. */
export const FLAGS_PER_PAGE = 6

function introOf(row: QuizItemRow): GameIntro | null {
  if (row.kind !== 'question' || !row.question) return null
  const content = row.question.content as { variant?: unknown } | null
  const variant = row.question.format === 'duel' && typeof content?.variant === 'string' ? content.variant : undefined
  return variant ? { format: row.question.format, variant } : { format: row.question.format }
}

const sameGame = (a: GameIntro | null, b: GameIntro | null) => !!a && !!b && a.format === b.format && a.variant === b.variant

/**
 * Insère un écran d'annonce virtuel avant chaque nouveau jeu (format différent de la question précédente,
 * ou autre variante de duel) : à l'écran, tout le monde sait à quoi on va jouer avant la première question.
 */
export function withIntros(rows: QuizItemRow[]): QuizItemRow[] {
  const out: QuizItemRow[] = []
  let previous: GameIntro | null = null
  for (const row of rows) {
    const game = introOf(row)
    if (game && !sameGame(game, previous)) {
      out.push({ id: `intro:${row.id}`, position: row.position, kind: 'intro', label: getFormat(game.format).label, question: null, intro: game })
    }
    if (game) previous = game
    out.push(row)
  }
  return out
}

const isBoard = (r: QuizItemRow | undefined) => r?.kind === 'intro' && !!r.intro?.board

/**
 * Avant le premier drapeau de chaque tableau, un écran virtuel « tableau vide » : on découvre le tableau,
 * puis le premier drapeau arrive au clic suivant (aucune réponse possible avant).
 */
export function withFlagBoards(rows: QuizItemRow[]): QuizItemRow[] {
  const out: QuizItemRow[] = []
  let i = 0
  while (i < rows.length) {
    if (!isFlag(rows[i])) { out.push(rows[i++]); continue }
    let end = i
    while (isFlag(rows[end + 1])) end++
    const total = end - i + 1
    const count = Math.ceil(total / FLAGS_PER_PAGE)
    for (let k = i; k <= end; k++) {
      const pos = k - i
      if (pos % FLAGS_PER_PAGE === 0) {
        const number = pos / FLAGS_PER_PAGE + 1
        out.push({
          id: `board:${rows[k].id}`, position: rows[k].position, kind: 'intro', label: 'Drapeaux', question: null,
          intro: { format: 'drapeaux', board: { number, count, size: Math.min(FLAGS_PER_PAGE, total - pos) } },
        })
      }
      out.push(rows[k])
    }
    i = end + 1
  }
  return out
}

export interface DrapeauxPage {
  /** Case du drapeau courant dans la page (0 à 5). */
  slot: number
  /** Nombre de cases de la page. */
  size: number
  /** Numéro de page (à partir de 1) et nombre de pages de la série. */
  number: number
  count: number
  /** Drapeaux déjà joués de la page, avec leur pays. */
  done: { flagImage: string; country: string }[]
}

const isFlag = (r: QuizItemRow | undefined) => r?.kind === 'question' && r.question?.format === 'drapeaux'

/**
 * Page de drapeaux de l'élément `index` : la série de drapeaux consécutifs est découpée en pages de 6
 * (les écrans « tableau vide » intercalés ne coupent pas la série).
 */
export function drapeauxPage(rows: QuizItemRow[], index: number): DrapeauxPage | null {
  if (!isFlag(rows[index])) return null
  const inSeries = (r: QuizItemRow | undefined) => isFlag(r) || isBoard(r)
  let start = index
  while (inSeries(rows[start - 1])) start--
  let end = index
  while (inSeries(rows[end + 1])) end++
  const flags = rows.slice(start, end + 1).filter(isFlag)
  const pos = flags.indexOf(rows[index])
  const pageStart = Math.floor(pos / FLAGS_PER_PAGE) * FLAGS_PER_PAGE
  return {
    slot: pos % FLAGS_PER_PAGE,
    size: Math.min(FLAGS_PER_PAGE, flags.length - pageStart),
    number: Math.floor(pos / FLAGS_PER_PAGE) + 1,
    count: Math.ceil(flags.length / FLAGS_PER_PAGE),
    done: flags.slice(pageStart, pos).map((r) => {
      const c = r.question!.content as { flagImage?: unknown; country?: unknown }
      return { flagImage: String(c.flagImage ?? ''), country: String(c.country ?? '') }
    }),
  }
}

/** Un jeu du sommaire de la télécommande : `start`..`end` = ses éléments (annonce comprise), `items` = ses questions. */
export interface OutlineGroup { title: string; start: number; end: number; items: { index: number; label: string }[] }

/**
 * Sommaire de la partie, un groupe par jeu (questions consécutives du même jeu, avec leur écran d'annonce),
 * et un groupe par titre ou écran de scores. Sert à revenir sur un jeu pendant la soirée.
 */
export function buildOutline(rows: QuizItemRow[]): OutlineGroup[] {
  const groups: OutlineGroup[] = []
  let cur: OutlineGroup | null = null
  let game: GameIntro | null = null
  const open = (title: string, i: number, g: GameIntro | null) => {
    cur = { title, start: i, end: i, items: [] }
    groups.push(cur)
    game = g
    return cur
  }
  rows.forEach((row, i) => {
    if (row.kind === 'intro' && row.intro) {
      if (row.intro.board && cur && sameGame(game, { format: row.intro.format })) { cur.end = i; return }
      if (!row.intro.board) { open(introText(row.intro.format, row.intro.variant).title, i, row.intro); return }
    }
    const g = introOf(row)
    if (g) {
      const group: OutlineGroup = cur && sameGame(g, game) ? cur : open(introText(g.format, g.variant).title, i, g)
      let label = row.label ?? ''
      if (!label) {
        try { label = getFormat(g.format).summary(row.question!.content as never) } catch { label = '' }
      }
      group.items.push({ index: i, label: label || `Question ${group.items.length + 1}` })
      group.end = i
      return
    }
    open(row.label ?? (row.kind === 'scores' ? 'Scores' : row.kind === 'intro' ? 'Drapeaux' : 'Titre'), i, null)
    cur = null
    game = null
  })
  return groups
}
