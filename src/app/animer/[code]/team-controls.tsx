import type { TeamView } from '@/engine/snapshot'

type Reason = 'bonus' | 'correction'

export function TeamControls({
  teams, busy, onAdjust,
}: {
  teams: TeamView[]
  busy: string | null
  onAdjust: (teamId: string, points: number, reason: Reason) => void
}) {
  const btn = 'min-h-12 flex-1 rounded-full border border-gold/50 px-2 text-base font-bold text-cream active:bg-gold/15 disabled:opacity-40'
  const adjust = (t: TeamView, points: number, reason: Reason, label: string) => (
    <button type="button" className={btn} disabled={busy === `adj:${t.id}:${reason}:${points}`} onClick={() => onAdjust(t.id, points, reason)}>
      {label}
    </button>
  )
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-bold tracking-[0.1em] text-gold-light">POINTS PAR ÉQUIPE</h2>
      {teams.map((t) => (
        <div key={t.id} className="flex flex-col gap-2 rounded-xl border border-gold/20 bg-black/25 p-3" style={{ borderLeft: `8px solid ${t.color}` }}>
          <p className="font-bold">{t.name} · {t.score}</p>
          <div className="flex gap-2">
            {adjust(t, 1, 'bonus', '+1 bonus')}
            {adjust(t, -1, 'correction', '−1')}
            {adjust(t, 1, 'correction', '+1')}
          </div>
        </div>
      ))}
    </section>
  )
}
