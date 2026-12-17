import { mediaUrl } from '@/client/media'
import { TeamName } from '@/components/TeamName'
import { focusStyle, readFocus } from '@/lib/photo-focus'
import type { ScreenViewProps } from '../types'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

interface Page {
  slot: number
  size: number
  number: number
  count: number
  done: { photo?: string; name?: string; country?: string; flag?: string; focus?: unknown }[]
}

function readPage(v: unknown): Page | null {
  const p = v as Partial<Page> | null | undefined
  if (!p || typeof p.slot !== 'number' || typeof p.size !== 'number' || !Array.isArray(p.done)) return null
  return { slot: p.slot, size: p.size, number: p.number ?? 1, count: p.count ?? 1, done: p.done }
}

function Photo({ src, alt, focus }: { src: string; alt: string; focus?: unknown }) {
  // Cadrage réglé dans l'atelier (point du visage, zoom) ; sinon calée sur le haut, là où est la tête.
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={mediaUrl(src)} alt={alt} className="absolute inset-0 h-full w-full object-cover" style={focusStyle(readFocus(focus))} /> : null
}

function Header({ page, children }: { page: Pick<Page, 'number' | 'count'>; children?: React.ReactNode }) {
  return (
    <div className="flex h-24 w-full shrink-0 items-center justify-between gap-6">
      <h1 className="flex items-baseline gap-5">
        <span className="gold-text font-display text-7xl font-black leading-none">Le jeu du raciste</span>
        {page.count > 1 ? <span className="text-3xl tracking-[0.3em] text-gold-light">TABLEAU {page.number}/{page.count}</span> : null}
      </h1>
      {children}
    </div>
  )
}

/** Deux lignes sous chaque tête : le nom (affiché avec la photo), puis le pays et son petit drapeau (réponse) ; hauteur fixe. */
function Caption({ name, country, flag, current }: { name: string; country: string; flag?: string; current?: boolean }) {
  return (
    <figcaption className="flex h-36 shrink-0 flex-col items-center justify-start gap-1 text-center">
      <span className="flex min-h-12 w-full items-center justify-center text-3xl font-semibold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]">{name || <span className="text-cream/40">?</span>}</span>
      <span className="flex min-h-14 w-full items-center justify-center gap-3 text-4xl font-bold leading-tight text-gold">
        {country ? (
          <span key="country" className={`flex min-w-0 items-center gap-3 ${current ? 'tv-fade-in' : ''}`}>
            {flag ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={flag} alt="" className="h-10 w-auto shrink-0 rounded-md shadow-[0_0_0_2px_rgba(232,199,122,0.6)]" />
            ) : null}
            <span className="leading-tight [overflow-wrap:anywhere]">{country}</span>
          </span>
        ) : null}
      </span>
    </figcaption>
  )
}

function EmptySlot({ n }: { n: number }) {
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border-2 border-dashed border-gold/30 bg-black/20">
        <span className="font-display text-8xl font-black text-gold/25">{n}</span>
      </div>
      <span aria-hidden className="h-36 shrink-0" />
    </div>
  )
}

const grid = (size: number) => ({ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` })
const shell = 'flex h-full min-h-0 w-full flex-col items-center gap-5 overflow-hidden px-10 py-6'
const anecdoteBox = 'flex h-20 w-full shrink-0 items-center justify-center'

/** Tableau encore vide, avant sa première tête (écran virtuel entre deux clics). */
export function RacisteCover({ board }: { board: { number: number; count: number; size: number } }) {
  return (
    <div className={`tv-fade-in ${shell}`}>
      <Header page={board} />
      <div className="grid min-h-0 w-full flex-1 gap-8" style={grid(board.size)}>
        {Array.from({ length: board.size }, (_, i) => <EmptySlot key={i} n={i + 1} />)}
      </div>
      <div className={anecdoteBox} />
    </div>
  )
}

/**
 * Tableau de 3 têtes : les têtes déjà jouées restent avec leur nom et leur pays, la tête en jeu est mise en valeur
 * (avec son nom ; son pays et son drapeau à la réponse), les cases suivantes attendent leur tour.
 */
export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const photo = str(view.data.photo)
  const name = str(view.data.name)
  const country = str(view.data.country)
  const anecdote = str(view.data.anecdote)
  const page = readPage(view.data.page) ?? { slot: 0, size: 1, number: 1, count: 1, done: [] }
  const winner = round?.winner ? teams.find((t) => t.id === round.winner?.teamId) : undefined

  return (
    <div className={shell}>
      <Header page={page}>
        {winner ? (
          <p key="banner" className="tv-fade-in font-elegant text-5xl italic text-cream">
            <TeamName team={winner} /> a trouvé !
          </p>
        ) : null}
      </Header>

      <div className="grid min-h-0 w-full flex-1 gap-8" style={grid(page.size)}>
        {Array.from({ length: page.size }, (_, i) => {
          const done = page.done[i]
          if (done) {
            return (
              <figure key={i} className="flex min-h-0 flex-col gap-3">
                <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-2 border-gold/50 bg-black/30">
                  <Photo src={str(done.photo)} alt={str(done.name)} focus={done.focus} />
                </div>
                <Caption name={str(done.name)} country={str(done.country)} flag={str(done.flag)} />
              </figure>
            )
          }
          if (i === page.slot) {
            return (
              <figure key={i} className="tv-fade-in flex min-h-0 flex-col gap-3">
                <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-4 border-gold bg-black/30 shadow-[0_0_40px_rgba(232,199,122,0.45)]">
                  <Photo key={photo} src={photo} alt={name || 'Pongiste à deviner'} focus={view.data.focus} />
                </div>
                <Caption name={name} country={country} flag={str(view.data.flag)} current />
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
