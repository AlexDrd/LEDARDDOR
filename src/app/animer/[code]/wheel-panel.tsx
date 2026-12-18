'use client'

import { useEffect, useRef } from 'react'
import { useRemaining } from '@/components/Countdown'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { textOn } from '@/lib/team-colors'
import { DEFAULT_WHEEL, wheelLegend, wheelScoreChanges, wheelSegments, wheelSpinMs } from '@/lib/wheel'

export type WheelCommand =
  | { type: 'wheelOpen'; teamId: string }
  | { type: 'wheelSpin'; spin: number }
  | { type: 'wheelRespin'; spin: number }
  | { type: 'wheelApply'; spin: number }
  | { type: 'wheelClose' }
  | { type: 'wheelLock'; locked: boolean }

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/**
 * Télécommande : afficher la roue des jokers pour une équipe (le temps de l'annoncer), la lancer,
 * puis appliquer la case, relancer ou ranger la roue.
 */
export function WheelPanel({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'wheel' | 'wheelSpins' | 'wheelConfig' | 'wheelLocked' | 'teams'>
  busy: string | null
  run: (key: string, cmd: WheelCommand) => Promise<boolean>
}) {
  const wheel = snapshot.wheel
  const config = snapshot.wheelConfig ?? DEFAULT_WHEEL
  const left = useRemaining(wheel?.startedAt != null ? wheel.startedAt + wheelSpinMs(config) : null)
  const name = (id: string) => snapshot.teams.find((t) => t.id === id)?.name ?? '?'
  const card = 'flex flex-col gap-3 rounded-2xl border border-gold/30 bg-black/25 p-4'
  const off = busy === 'wheel'
  // L'appli compte les points dès l'arrêt de la roue (une fois par roue) ; l'animateur corrige à la main au besoin.
  const landed = !!wheel && wheel.segment !== null && wheel.startedAt !== null && left === 0
  const sentFor = useRef<number | null>(null)
  useEffect(() => {
    if (!wheel || !landed || wheel.applied || sentFor.current === wheel.spin) return
    sentFor.current = wheel.spin
    void run('wheel', { type: 'wheelApply', spin: wheel.spin })
  }, [landed, wheel, run])

  const locked = !!snapshot.wheelLocked
  const lock = (
    <button
      type="button"
      disabled={busy === 'wheelLock'}
      aria-pressed={locked}
      onClick={() => void run('wheelLock', { type: 'wheelLock', locked: !locked })}
      className={`min-h-12 rounded-2xl border-2 px-3 text-base font-bold disabled:opacity-40 ${locked ? 'border-red-300/70 bg-red-950/50 text-red-200' : 'border-gold/50 text-gold-light'}`}
    >
      {locked ? '🔒 Roue bloquée aux joueurs · rendre la main' : '🔓 Joueurs libres de l’invoquer · bloquer'}
    </button>
  )

  if (!wheel) {
    const open = (t: TeamView) => {
      const used = snapshot.wheelSpins[t.id] ?? 0
      if (used >= config.spins && !window.confirm(`${t.name} a déjà utilisé ${config.spins > 1 ? `ses ${config.spins} tours` : 'son tour'}. Afficher la roue quand même ?`)) return
      void run('wheel', { type: 'wheelOpen', teamId: t.id })
    }
    return (
      <section className={card} aria-label="Roue des jokers">
        <p className="text-sm tracking-[0.3em] text-gold-light">🎡 ROUE DES JOKERS</p>
        <div className="grid grid-cols-2 gap-2">
          {snapshot.teams.map((t) => {
            const left = Math.max(0, config.spins - (snapshot.wheelSpins[t.id] ?? 0))
            return (
              <button
                key={t.id}
                type="button"
                disabled={off}
                onClick={() => open(t)}
                className="flex min-h-14 min-w-0 flex-col items-center justify-center rounded-2xl px-2 py-1 font-bold disabled:opacity-40 active:brightness-90"
                style={{ backgroundColor: t.color, color: textOn(t.color) }}
              >
                <span className="max-w-full truncate text-lg">{t.name}</span>
                <span className="text-xs opacity-80">{left > 0 ? `${plural(left, 'tour')} restant${left > 1 ? 's' : ''}` : 'plus de tour'}</span>
              </button>
            )
          })}
        </div>
        <p className="text-xs text-cream/60">Affiche la roue sur la télé, sans la lancer. Entre deux questions, les joueurs peuvent aussi l’invoquer.</p>
        {lock}
      </section>
    )
  }

  const seg = wheel.segment === null ? undefined : wheelSegments(config)[wheel.segment]
  const idle = wheel.startedAt === null
  const spinning = !idle && (left === null || left > 0)
  const changes = seg ? wheelScoreChanges(seg, wheel.teamId, snapshot.teams) : []
  return (
    <section className={card} aria-label="Roue des jokers">
      <p className="text-sm tracking-[0.3em] text-gold-light">🎡 ROUE POUR {name(wheel.teamId).toUpperCase()}{wheel.respin ? ' · RELANCE' : ''}</p>
      {idle ? (
        <p className="text-sm text-cream/75">
          {wheel.calledBy ? `Invoquée par ${wheel.calledBy}. ` : ''}
          {locked ? 'Téléphones bloqués : toi seul peux la lancer.' : 'L’équipe la lance ou la range depuis ses téléphones : le premier qui appuie décide. Tu peux aussi le faire :'}
        </p>
      ) : null}
      {idle ? (
        <button
          type="button"
          disabled={off}
          onClick={() => void run('wheel', { type: 'wheelSpin', spin: wheel.spin })}
          className="gold-button min-h-20 rounded-2xl text-2xl font-black uppercase tracking-[0.1em] disabled:opacity-50 active:brightness-90"
        >
          🎡 Lancer la roue
        </button>
      ) : spinning || !seg ? (
        <p className="font-elegant text-2xl italic text-cream/80">La roue tourne…{wheel.by ? ` (lancée par ${wheel.by})` : ''}</p>
      ) : (
        <>
          <p className="flex items-center gap-3 text-2xl font-bold">
            <span className="text-4xl">{seg.emoji}</span>
            {seg.label}
          </p>
          <p className="text-base text-cream/80">{seg.detail}</p>
          {changes.length > 0 ? (
            <p className="rounded-xl bg-black/30 p-2 text-base font-bold">
              {wheel.applied ? '✓ Compté : ' : 'Comptage… '}
              {changes.map((c) => `${signed(c.points)} ${name(c.teamId)}`).join(', ')}
              <span className="block text-xs font-normal text-cream/60">Un souci ? Corrigez dans « Points par équipe » plus bas.</span>
            </p>
          ) : null}
          {seg.effect.kind === 'respin' ? (
            <button
              type="button"
              disabled={off}
              onClick={() => void run('wheel', { type: 'wheelRespin', spin: wheel.spin })}
              className="gold-button min-h-14 rounded-2xl text-lg font-bold disabled:opacity-50"
            >
              🔄 Remettre la roue pour relancer
            </button>
          ) : null}
          {seg.effect.kind === 'note' && seg.tone !== 'neutral' ? (
            <p className="rounded-xl bg-black/30 p-2 text-sm text-cream/70">À retenir pour la suite (pas encore automatique).</p>
          ) : null}
        </>
      )}
      <details className="rounded-xl bg-black/20 px-3 py-2" open={idle}>
        <summary className="cursor-pointer text-sm font-bold text-gold-light">📜 À lire : les cases de la roue</summary>
        <ul className="mt-2 flex flex-col gap-1.5">
          {wheelLegend(config, wheel.pool).map(({ segment: s, count }) => (
            <li key={s.id} className={`flex gap-2 text-sm leading-snug ${count > 0 ? '' : 'line-through opacity-45'}`}>
              <span className="shrink-0">{s.emoji}</span>
              <span><b>{s.label}{count > 1 ? ` ×${count}` : ''}</b>{s.detail ? ` — ${s.detail}` : ''}</span>
            </li>
          ))}
        </ul>
      </details>
      <button
        type="button"
        disabled={off}
        onClick={() => void run('wheel', { type: 'wheelClose' })}
        className="min-h-12 rounded-2xl border-2 border-white/40 text-base font-bold disabled:opacity-40"
      >
        Ranger la roue
      </button>
      {lock}
    </section>
  )
}
