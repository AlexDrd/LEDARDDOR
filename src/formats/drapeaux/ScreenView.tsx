import { mediaUrl } from '@/client/media'
import { FinderIcon } from '@/components/AvatarIcon'
import { TeamName } from '@/components/TeamName'
import type { ScreenViewProps } from '../types'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

interface Page {
  slot: number
  size: number
  number: number
  count: number
  done: { flagImage: string; country: string }[]
}

function readPage(v: unknown): Page | null {
  const p = v as Partial<Page> | null | undefined
  if (!p || typeof p.slot !== 'number' || typeof p.size !== 'number' || !Array.isArray(p.done)) return null
  return { slot: p.slot, size: p.size, number: p.number ?? 1, count: p.count ?? 1, done: p.done }
}

function Flag({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={mediaUrl(src)} alt={alt} className="absolute inset-0 h-full w-full object-contain p-3" /> : null
}

/** En-tête : le nom du jeu en grand, et le tableau en cours s'il y en a plusieurs. */
function Header({ page, children }: { page: Pick<Page, 'number' | 'count'>; children?: React.ReactNode }) {
  return (
    <div className="flex h-24 w-full shrink-0 items-center justify-between gap-6">
      <h1 className="flex shrink-0 items-baseline gap-5">
        <span className="gold-text whitespace-nowrap font-display text-[min(3.75rem,3.1vw)] font-black leading-none">DRAPEAUX DU MONDE</span>
        {page.count > 1 ? <span className="whitespace-nowrap text-[min(1.875rem,1.55vw)] tracking-[0.2em] text-gold-light">TABLEAU {page.number}/{page.count}</span> : null}
      </h1>
      {children}
    </div>
  )
}

function EmptySlot({ n }: { n: number }) {
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border-2 border-dashed border-gold/30 bg-black/20">
        <span className="font-display text-7xl font-black text-gold/25">{n}</span>
      </div>
      <span aria-hidden className="h-[5rem] shrink-0" />
    </div>
  )
}

const gridOf = (size: number) => {
  const cols = size <= 3 ? size : 3
  return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(size / cols)}, minmax(0, 1fr))` }
}
const shell = 'flex h-full min-h-0 w-full flex-col items-center gap-5 overflow-hidden px-10 py-6'
/** Place réservée en bas pour l'anecdote : le tableau ne bouge pas quand elle apparaît. */
const anecdoteBox = 'flex h-24 w-full shrink-0 items-center justify-center'

/** Tableau encore vide, avant son premier drapeau (écran virtuel entre deux clics). */
export function DrapeauxCover({ board }: { board: { number: number; count: number; size: number } }) {
  return (
    <div className={`tv-fade-in ${shell}`}>
      <Header page={board} />
      <div className="grid min-h-0 w-full flex-1 gap-6" style={gridOf(board.size)}>
        {Array.from({ length: board.size }, (_, i) => <EmptySlot key={i} n={i + 1} />)}
      </div>
      <div className={anecdoteBox} />
    </div>
  )
}

/**
 * Tableau de 6 drapeaux : les drapeaux déjà trouvés restent affichés avec leur pays,
 * le drapeau en jeu est mis en valeur, les cases suivantes attendent leur tour (rien ne bouge d'une question à l'autre).
 */
export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const flag = str(view.data.flagImage)
  const country = str(view.data.country)
  const anecdote = str(view.data.anecdote)
  const page = readPage(view.data.page) ?? { slot: 0, size: 1, number: 1, count: 1, done: [] }
  const winner = round?.winner ? teams.find((t) => t.id === round.winner?.teamId) : undefined

  return (
    <div className={shell}>
      <Header page={page}>
        {winner ? (
          <p key="banner" className={`tv-fade-in flex min-w-0 items-center gap-5 font-elegant italic leading-tight text-cream ${winner.name.length > 16 ? 'text-[min(2.1rem,1.75vw)]' : 'text-[min(3rem,2.5vw)]'}`}>
            <FinderIcon player={round?.winner?.player} size="6rem" />
            <span><TeamName team={winner} /> a trouvé !</span>
          </p>
        ) : null}
      </Header>

      <div className="grid min-h-0 w-full flex-1 gap-6" style={gridOf(page.size)}>
        {Array.from({ length: page.size }, (_, i) => {
          const done = page.done[i]
          const current = i === page.slot
          if (done) {
            return (
              <figure key={i} className="flex min-h-0 flex-col gap-3">
                <div className="relative min-h-0 flex-1 rounded-2xl border-2 border-gold/50 bg-white">
                  <Flag src={done.flagImage} alt={`Drapeau : ${done.country}`} />
                </div>
                <figcaption className="flex h-[5rem] shrink-0 items-center justify-center text-center text-3xl font-bold leading-tight [overflow-wrap:anywhere] [text-wrap:balance] text-gold-light">{done.country}</figcaption>
              </figure>
            )
          }
          if (current) {
            return (
              <figure key={i} className="tv-fade-in flex min-h-0 flex-col gap-3">
                <div className="relative min-h-0 flex-1 rounded-2xl border-4 border-gold bg-white shadow-[0_0_40px_rgba(232,199,122,0.45)]">
                  <Flag key={flag} src={flag} alt={country ? `Drapeau : ${country}` : 'Drapeau à deviner'} />
                </div>
                <figcaption className="flex h-[5rem] shrink-0 items-center justify-center text-center text-3xl font-bold leading-tight [overflow-wrap:anywhere] [text-wrap:balance] text-gold">
                  {country ? <span key="country" className="tv-fade-in">{country}</span> : <span className="text-cream/50">?</span>}
                </figcaption>
              </figure>
            )
          }
          return <EmptySlot key={i} n={i + 1} />
        })}
      </div>

      <div className={anecdoteBox}>
        {anecdote ? (
          <p key="anecdote" className="tv-fade-in line-clamp-2 max-w-[85%] text-center font-elegant text-3xl italic leading-snug text-cream">
            {anecdote}
          </p>
        ) : null}
      </div>
    </div>
  )
}
