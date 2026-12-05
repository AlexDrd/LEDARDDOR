'use client'

import type { TeamView } from '@/engine/snapshot'
import type { PublicItemView, ScreenViewProps } from '../types'
import { duel, type DuelContent } from './definition'
import { ScreenView } from './ScreenView'

const TEAMS: TeamView[] = [
  { id: 'a', name: 'Équipe A', color: '#3b82f6', score: 0, players: 0, nicknames: [] },
  { id: 'b', name: 'Équipe B', color: '#ef4444', score: 0, players: 0, nicknames: [] },
]

/** Manche fictive, sans jugement : toutes les équipes à pleine vie, aucune citation. */
function fakeRound(lives: number): ScreenViewProps['round'] {
  const l = Number.isInteger(lives) && lives >= 1 ? lives : 1
  return {
    status: 'closed',
    winner: null,
    duel: {
      teams: TEAMS.map((t) => ({ teamId: t.id, lives: l, alive: true })),
      turnTeamId: null, last: null, cited: [], winnerTeamId: null, exhausted: false, n: 0,
    },
  }
}

/** Aperçu : présentation, (visages : mémorisation) et résultat, avec deux équipes fictives. */
export function Preview({ content }: { content: DuelContent }) {
  const faces = content.variant === 'visages'
  const steps = [
    { step: 0, title: 'Présentation' },
    ...(faces ? [{ step: 1, title: 'Mémorisation' }] : []),
    { step: faces ? 3 : 2, title: 'Résultat' },
  ]
  const round = fakeRound(content.lives)
  return (
    <div className="flex flex-col gap-4">
      {steps.map(({ step, title }) => {
        const view: PublicItemView = { format: 'duel', step, data: duel.publicView(content, step) }
        return (
          <section key={step} className="overflow-hidden rounded-2xl bg-[#16222b] p-3">
            <h3 className="mb-2 text-sm text-white/70">{title}</h3>
            <div className="origin-top-left" style={{ zoom: 0.3 }}>
              <ScreenView view={view} round={step === 0 ? null : round} teams={TEAMS} stepStartedAt={null} />
            </div>
          </section>
        )
      })}
    </div>
  )
}
