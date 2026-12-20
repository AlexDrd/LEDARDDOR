import { getFormat } from '@/formats/registry'
import { PROGRAMME_LABEL, WHEEL_TITLE, gameTitle, introText, isProgramme, isSurprise } from '@/formats/intros'
import { smallFlagOf } from '@/lib/pongistes'
import { readFocus } from '@/lib/photo-focus'
import type { FormatId } from '@/formats/types'
import type { GameIntro, QuizItemRow } from './store'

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
 * Un jeu surprise s'annonce en deux temps ; s'il suit un autre jeu surprise, la catégorie n'est pas annoncée de nouveau.
 */
export function withIntros(rows: QuizItemRow[]): QuizItemRow[] {
  const out: QuizItemRow[] = []
  let previous: GameIntro | null = null
  for (const row of rows) {
    const game = introOf(row)
    if (game && !sameGame(game, previous)) {
      const surprise = isSurprise(game.format) && !(previous && isSurprise(previous.format))
      out.push({ id: `intro:${row.id}`, position: row.position, kind: 'intro', label: getFormat(game.format).label, question: null, intro: surprise ? { ...game, surprise } : game })
    }
    if (game) previous = game
    out.push(row)
  }
  return out
}

const isProgrammeRow = (r: QuizItemRow) => r.kind === 'title' && isProgramme(r.label)

/**
 * Tout quiz commence par « Au programme » : écran virtuel, au début (après les titres d'ouverture).
 * Un titre « Au programme » placé à la main dans le quiz garde sa place ; un quiz sans question n'a rien à présenter.
 */
export function withAutoProgramme(rows: QuizItemRow[]): QuizItemRow[] {
  if (rows.some(isProgrammeRow) || !rows.some((r) => introOf(r))) return rows
  const at = rows.findIndex((r) => r.kind !== 'title')
  return [...rows.slice(0, at), { id: 'programme', position: rows[at].position, kind: 'title', label: PROGRAMME_LABEL, question: null }, ...rows.slice(at)]
}

/** Titre « Au programme » : tous les jeux du quiz, chacun une fois et dans l'ordre où ils arrivent (les jeux surprise : une seule ligne), puis la roue. */
export function withProgramme(rows: QuizItemRow[]): QuizItemRow[] {
  if (!rows.some(isProgrammeRow)) return rows
  const games = rows.map(introOf).filter((g) => g !== null)
  const byTitle = new Map(games.map((g) => [gameTitle(g.format, g.variant), isSurprise(g.format) ? 'surprise' : g.variant ?? g.format] as const))
  const programme = [...[...byTitle].map(([title, id]) => ({ id, title })), { id: 'roue', title: WHEEL_TITLE }]
  return rows.map((r) => (isProgrammeRow(r) ? { ...r, label: PROGRAMME_LABEL, programme } : r))
}

const isBoard = (r: QuizItemRow | undefined) => r?.kind === 'intro' && !!r.intro?.board

/** Jeux en tableau : leurs questions consécutives s'affichent ensemble, par tableaux de cette taille. */
export const BOARD_SIZE: Partial<Record<FormatId, number>> = { drapeaux: 6, raciste: 3 }
/** Taille d'un tableau de drapeaux à l'écran. */
export const FLAGS_PER_PAGE = BOARD_SIZE.drapeaux!

const str = (v: unknown) => String(v ?? '')
/** Ce qui reste affiché dans une case déjà jouée (allow-list : jamais tout le contenu). */
function doneCell(format: FormatId, content: unknown): Record<string, unknown> {
  const c = (content ?? {}) as Record<string, unknown>
  if (format === 'raciste') {
    const flag = smallFlagOf(str(c.country))
    const focus = readFocus(c.focus)
    return { photo: str(c.photo), name: str(c.name), country: str(c.country), ...(flag ? { flag } : {}), ...(focus ? { focus } : {}) }
  }
  return { flagImage: str(c.flagImage), country: str(c.country) }
}

/** Format de la question si c'est un jeu en tableau, sinon null. */
const boardFormat = (r: QuizItemRow | undefined): FormatId | null =>
  r?.kind === 'question' && r.question && BOARD_SIZE[r.question.format] ? r.question.format : null

/**
 * Avant la première question de chaque tableau (drapeaux, têtes du jeu du raciste), un écran virtuel « tableau vide » :
 * on découvre le tableau, puis la première question arrive au clic suivant (aucune réponse possible avant).
 */
export function withBoards(rows: QuizItemRow[]): QuizItemRow[] {
  const out: QuizItemRow[] = []
  let i = 0
  while (i < rows.length) {
    const format = boardFormat(rows[i])
    if (!format) { out.push(rows[i++]); continue }
    const size = BOARD_SIZE[format]!
    let end = i
    while (boardFormat(rows[end + 1]) === format) end++
    const total = end - i + 1
    const count = Math.ceil(total / size)
    for (let k = i; k <= end; k++) {
      const pos = k - i
      if (pos % size === 0) {
        const number = pos / size + 1
        out.push({
          id: `board:${rows[k].id}`, position: rows[k].position, kind: 'intro', label: getFormat(format).label, question: null,
          intro: { format, board: { number, count, size: Math.min(size, total - pos) } },
        })
      }
      out.push(rows[k])
    }
    i = end + 1
  }
  return out
}

export interface BoardPage {
  /** Case de la question courante dans le tableau (à partir de 0). */
  slot: number
  /** Nombre de cases du tableau. */
  size: number
  /** Numéro du tableau (à partir de 1) et nombre de tableaux de la série. */
  number: number
  count: number
  /** Cases déjà jouées du tableau, avec leur réponse (drapeau et pays ; tête, nom et pays). */
  done: Record<string, unknown>[]
}

/**
 * Tableau de la question `index` : la série de questions consécutives du même jeu en tableau est découpée
 * en tableaux de BOARD_SIZE (les écrans « tableau vide » intercalés ne coupent pas la série).
 */
export function boardPage(rows: QuizItemRow[], index: number): BoardPage | null {
  const format = boardFormat(rows[index])
  if (!format) return null
  const size = BOARD_SIZE[format]!
  const same = (r: QuizItemRow | undefined) => boardFormat(r) === format
  const inSeries = (r: QuizItemRow | undefined) => same(r) || (isBoard(r) && r!.intro!.format === format)
  let start = index
  while (inSeries(rows[start - 1])) start--
  let end = index
  while (inSeries(rows[end + 1])) end++
  const cells = rows.slice(start, end + 1).filter(same)
  const pos = cells.indexOf(rows[index])
  const pageStart = Math.floor(pos / size) * size
  return {
    slot: pos % size,
    size: Math.min(size, cells.length - pageStart),
    number: Math.floor(pos / size) + 1,
    count: Math.ceil(cells.length / size),
    done: cells.slice(pageStart, pos).map((r) => doneCell(format, r.question!.content)),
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
    open(row.label ?? (row.kind === 'scores' ? 'Scores' : row.kind === 'intro' && row.intro ? getFormat(row.intro.format).label : 'Titre'), i, null)
    cur = null
    game = null
  })
  return groups
}
