import { AvatarIcon } from '@/components/AvatarIcon'
import { TeamName } from '@/components/TeamName'
import type { FinderView, TeamView } from '@/engine/snapshot'
import type { ScreenViewProps } from '../types'
import { mediaUrl } from '@/client/media'
import { Countdown } from '@/components/Countdown'
import { closestGuess, effectiveWinnerId, euro, lastGuesses, nearBonus, type Guess, verdictArrow, verdictLabel } from './view-logic'
import { CountUp } from './CountUp'
import { TeamDot } from '@/components/TeamDot'
import { Confetti } from '@/app/ecran/[code]/Confetti'

interface Item { id: string; name: string; description?: string; image: string }

const GOLD = 'text-gold'

function Photo({ item, className }: { item: Item; className: string }) {
  // Image vide (aperçu de l'atelier) : case neutre, jamais d'<img src="">.
  if (!item.image) return <span aria-hidden className={`${className} bg-white/10`} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(item.image)} alt="" className={`${className} object-contain`} />
}

/** Cellule verticale : le nom en entier en haut, l'image aussi grande que possible, puis la description. */
function BigCell({ item }: { item: Item }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col items-center gap-2 overflow-hidden rounded-2xl border border-gold/30 bg-black/25 px-2 py-3">
      {/* Nom jamais coupé : il passe à la ligne autant qu'il faut. */}
      <p className="w-full shrink-0 text-center text-[1.65rem] font-bold leading-tight text-cream [overflow-wrap:anywhere] [text-wrap:balance]">{item.name}</p>
      {/* L'image prend toute la place libre de la carte, entière (jamais recadrée). */}
      <div className="relative min-h-[12vh] w-full flex-1">
        <Photo item={item} className="absolute inset-0 h-full w-full rounded-xl" />
      </div>
      {item.description ? <p className="line-clamp-3 w-full shrink-0 text-center text-xl leading-snug text-cream/75">{item.description}</p> : null}
    </div>
  )
}

const INK = 'text-[#2B0710]'

/**
 * Révélation en deux temps, sur une seule scène (les transitions ne jouent que sur transform et opacity) :
 * 1. le total défile au centre, avec l'équipe gagnante ou la proposition la plus proche ;
 * 2. le total recule à gauche et un ticket de caisse entre à droite, prix cachés ;
 * 3. tous les prix s'affichent d'un coup.
 */
function Reveal({ items, prices, ticket, total, winner, finder, history, teams }: {
  items: Item[]
  prices: number[]
  /** Le ticket de caisse est entré (prix encore cachés tant que `prices` est vide). */
  ticket: boolean
  total: number
  winner: TeamView | undefined
  /** Le joueur qui a donné le prix exact. */
  finder?: FinderView
  history: Guess[]
  teams: TeamView[]
}) {
  const split = ticket
  const closest = winner ? null : closestGuess(history, total)
  const closestTeam = closest ? teams.find((t) => t.id === closest.guess.teamId) : undefined
  // Le même calcul que le serveur (`turns.bonus`) : la plus proche gagne 1 point à moins de 5 %, 2 à moins de 1 %.
  const bonus = closest ? nearBonus(closest.gap, total) : 0
  const long = euro(total).length > 10
  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Victoire : confettis tant que le total est seul au centre. */}
      {winner && !split ? <Confetti /> : null}
      {/* Le total : au centre, puis en retrait à gauche. */}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center gap-6 px-12 text-center transition-transform duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${split ? '-translate-x-[25%] scale-[0.66]' : ''}`}
      >
        <p className="text-3xl tracking-[0.5em] text-gold-light">LE JUSTE PRIX ÉTAIT</p>
        <div className="gold-rule w-[36rem]" />
        <CountUp
          value={total}
          animate={!split}
          className={`gold-text font-display font-black leading-none tabular-nums ${long ? 'text-[7.5rem]' : 'text-[10rem]'}`}
        />
        <div className="gold-rule w-[36rem]" />
        {winner ? (
          <div className="tv-fade-in flex items-center gap-6 font-elegant text-6xl italic text-cream" style={{ animationDelay: '2.4s' }}>
            <AvatarIcon id={finder?.avatar} size="14vh" />
            <p>Bravo à l&apos;équipe <TeamName team={winner} /> !</p>
          </div>
        ) : (
          <div className="tv-fade-in flex flex-col items-center gap-3" style={{ animationDelay: '2.4s' }}>
            <p className="font-elegant text-6xl italic text-cream">Personne n&apos;a trouvé…</p>
            {closest && closestTeam ? (
              <p className="text-4xl text-cream/85">
                Le plus proche : <TeamName team={closestTeam} /> avec <span className="font-bold text-gold-light">{euro(closest.guess.value)}</span>
                <span className="text-cream/60"> (à {euro(closest.gap)} près)</span>
              </p>
            ) : null}
            {closest && closestTeam && bonus > 0 ? (
              <p className="tv-fade-in rounded-full border-2 border-gold bg-black/40 px-8 py-2 text-4xl font-bold text-gold-light" style={{ animationDelay: '3.2s' }}>
                🎯 +{bonus} point{bonus > 1 ? 's' : ''} bonus : à moins de {bonus > 1 ? '1' : '5'} % !
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* Le ticket de caisse : entre à droite au premier prix. */}
      <div
        aria-hidden={!split}
        className={`absolute inset-y-0 right-[3%] flex w-[46%] flex-col justify-center transition duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${split ? 'translate-x-0 opacity-100' : 'translate-x-[15%] opacity-0'}`}
      >
        <div className={`receipt relative rotate-[0.6deg] bg-[#fbf3e2] px-10 py-8 shadow-[0_24px_60px_rgba(0,0,0,0.55)] ${INK}`}>
          <p className="text-center font-display text-4xl font-black tracking-[0.25em]">LE JUSTE PRIX</p>
          <p className="mt-1 whitespace-nowrap text-center text-xl tracking-[0.3em] opacity-60">TICKET DE CAISSE</p>
          <div className="my-5 border-t-2 border-dashed border-[#2B0710]/40" />
          <ul className="flex flex-col gap-4">
            {items.map((it, i) => {
              const price = prices[i]
              return (
                <li key={it.id} className="flex items-center gap-4">
                  <Photo item={it} className="h-16 w-16 shrink-0 rounded-md bg-white" />
                  {/* Nom en entier : il passe à la ligne (3 lignes au plus) plutôt que d'être coupé. */}
                  <span className="line-clamp-3 min-w-0 flex-1 text-[2rem] font-bold leading-tight [overflow-wrap:anywhere] [text-wrap:balance]">{it.name}</span>
                  <span aria-hidden className="h-0 w-10 shrink-0 border-b-4 border-dotted border-[#2B0710]/30" />
                  {price === undefined ? (
                    <span className="shrink-0 text-4xl font-black tracking-[0.2em] opacity-25">???</span>
                  ) : (
                    <span className="tv-fade-in shrink-0 text-4xl font-black tabular-nums">{euro(price)}</span>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="my-5 border-t-2 border-dashed border-[#2B0710]/40" />
          <div className="flex items-baseline justify-between gap-6">
            <span className="font-display text-4xl font-black tracking-[0.2em]">TOTAL</span>
            <span className="text-6xl font-black tabular-nums">{euro(total)}</span>
          </div>
          <p className="mt-5 text-center text-xl italic opacity-60">Ni repris ni échangé · Merci de votre visite</p>
        </div>
      </div>
    </div>
  )
}

export function ScreenView({ view, round, teams }: ScreenViewProps) {
  const data = view.data as { items?: Item[]; prices?: number[]; total?: number; ticket?: boolean }
  const items = data.items ?? []
  const prices = data.prices ?? []
  const byId = (id: string | null | undefined) => teams.find((t) => t.id === id)
  const turn = round?.turn
  const winner = byId(effectiveWinnerId(round))
  const history = turn?.history ?? []
  const cols = items.length === 1 ? 1 : items.length <= 4 && items.length !== 3 ? 2 : 3
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(items.length / cols) || 1}, minmax(0, 1fr))` }
  const gridClass = 'grid min-h-0 flex-1 gap-4'
  const wrap = 'flex h-full min-h-0 w-full flex-col gap-4 overflow-hidden px-8 py-5'

  // Révélation : le total d'abord, puis le ticket de caisse (prix cachés), puis tous les prix d'un coup.
  if (view.step >= 2) {
    return (
      <Reveal
        items={items}
        prices={prices}
        ticket={data.ticket === true}
        total={data.total ?? 0}
        winner={winner}
        finder={round?.winner?.player}
        history={history}
        teams={teams}
      />
    )
  }

  // Étape 0 : présentation.
  if (view.step === 0 || !turn) {
    return (
      <div className={wrap}>
        <h1 className="shrink-0 text-center text-4xl font-bold leading-tight text-cream">Trouvez le prix total !</h1>
        <div className={gridClass} style={grid}>
          {items.map((it) => <BigCell key={it.id} item={it} />)}
        </div>
      </div>
    )
  }

  // Étape 1 : manche tour par tour.
  const closed = round?.status === 'closed'
  const last = history[history.length - 1]
  // Trouvé : la manche passe d'elle-même à l'étape 2 (l'écran du juste prix, compteur et confettis).
  // Revenu ici (Préc., sommaire), on montre la proposition gagnante, jamais un doublon de l'étape 2.
  const won = closed && !!winner && last?.verdict === 'exact'
  const current = byId(turn.teamId)
  // Les propositions en colonne, la plus récente en haut (en grand, avec le verdict) ; bien plus qu'il n'en tient sur une télé.
  const recent = lastGuesses(history, 40)
  return (
    <div className={wrap}>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-8">
        {won ? null : closed ? (
          <p className="tv-fade-in text-3xl font-bold leading-tight text-cream/80">Manche terminée</p>
        ) : (
          <>
            {current ? (
              <span className="flex items-center gap-3 text-3xl font-bold leading-tight text-cream">
                Au tour de <TeamDot team={current} mark={null} size="4vh" />
              </span>
            ) : null}
            <Countdown deadline={turn.deadline} className="text-3xl font-bold tabular-nums text-gold" />
          </>
        )}
      </div>
      <div className="flex min-h-0 w-full flex-1 gap-4">
        {/* Les objets en grand, avec leurs détails, pendant toute la manche. */}
        <div className={`${gridClass} min-w-0`} style={grid}>
          {items.map((it) => <BigCell key={it.id} item={it} />)}
        </div>
        {/* Les propositions empilées, dans l'ordre où elles ont été dites (pastille de l'équipe, jamais le nom). */}
        {/* Secondaires à l'écran (chacun les voit aussi sur son téléphone) : colonne étroite, place aux objets. */}
        <aside className="flex w-[15%] shrink-0 flex-col gap-2 overflow-hidden rounded-2xl border border-gold/20 bg-black/20 px-3 py-3">
          <p className="shrink-0 text-center text-base tracking-[0.2em] text-gold-light/80">PROPOSITIONS</p>
          {recent.length === 0 ? (
            <p className="flex flex-1 items-center justify-center text-center text-2xl font-bold leading-tight text-cream/60">Faites vos propositions !</p>
          ) : (
            // Colonne pleine : les plus anciennes passent dans une deuxième colonne, cachée. Aucune n'est donc coupée en deux.
            <ol className="flex min-h-0 flex-1 flex-col flex-wrap content-start gap-y-3 overflow-hidden p-0.5">
              {recent.map((g, i) => {
                const t = byId(g.teamId)
                const n = history.length - i
                if (i === 0) {
                  return (
                    <li key={n} className="tv-fade-in flex w-full shrink-0 flex-col items-center gap-1 rounded-xl bg-gold/15 px-2 py-2 ring-2 ring-gold/60">
                      <span className="flex items-center gap-3 font-bold leading-none tabular-nums text-cream">
                        {t ? <TeamDot team={t} mark={null} size="3vh" /> : null}
                        <span className={`whitespace-nowrap ${g.value >= 10_000_000 ? 'text-[min(1.4rem,1.15vw)]' : 'text-[min(1.875rem,1.55vw)]'}`}>{euro(g.value)}</span>
                      </span>
                      <span className={`whitespace-nowrap text-[min(1.5rem,1.25vw)] font-bold leading-tight ${g.verdict === 'exact' ? GOLD : 'text-gold-light'}`}>
                        {verdictLabel(g.verdict)} {verdictArrow(g.verdict)}
                      </span>
                    </li>
                  )
                }
                return (
                  <li key={n} className={`flex w-full shrink-0 items-center gap-3 px-2 text-[min(1.5rem,1.25vw)] leading-tight tabular-nums ${i < 4 ? 'text-cream' : 'text-cream/70'}`}>
                    {t ? <TeamDot team={t} mark={null} size="2.6vh" /> : null}
                    <span className="flex-1 whitespace-nowrap">{euro(g.value)}</span>
                    <span aria-label={verdictLabel(g.verdict)} className="text-gold-light">{verdictArrow(g.verdict)}</span>
                  </li>
                )
              })}
            </ol>
          )}
        </aside>
      </div>
    </div>
  )
}
