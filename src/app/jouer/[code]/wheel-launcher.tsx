'use client'

import { useState } from 'react'
import { useAmbiancePictures } from '@/client/ambiance'
import { useRemaining } from '@/components/Countdown'
import { SweatyMonkey } from '@/components/theme/SweatyMonkey'
import { TeamName } from '@/components/TeamName'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { WHEEL_SEGMENTS, WHEEL_SPIN_MS } from '@/lib/wheel'

/**
 * Téléphone d'un joueur quand la roue est à l'écran : le grand dilemme pour son équipe,
 * lancer ou ranger (le premier qui appuie décide) ; l'autre équipe regarde.
 * À monter avec `key={wheel.spin}` : chaque roue repart d'un bouton neuf.
 */
export function WheelLauncher({ code, token, wheel, locked, myTeamId, teams }: {
  code: string
  token: string
  wheel: NonNullable<PublicSnapshot['wheel']>
  /** Téléphones bloqués par l'animateur : on regarde seulement. */
  locked: boolean
  myTeamId: string
  teams: TeamView[]
}) {
  const [sent, setSent] = useState<null | 'spin' | 'close'>(null)
  const face = useAmbiancePictures().dilemme
  const [error, setError] = useState<string | null>(null)
  const left = useRemaining(wheel.startedAt !== null ? wheel.startedAt + WHEEL_SPIN_MS : null)
  const team = teams.find((t) => t.id === wheel.teamId)
  const mine = wheel.teamId === myTeamId
  const landed = wheel.startedAt !== null && left === 0
  const seg = wheel.segment === null ? undefined : WHEEL_SEGMENTS[wheel.segment]

  async function choose(choice: 'spin' | 'close') {
    setSent(choice)
    setError(null)
    navigator.vibrate?.([40, 40, 120])
    try {
      const res = await fetch(`/api/games/${code}/wheel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, spin: wheel.spin, choice }),
      })
      if (!res.ok) throw new Error('wheel')
      // Trop tard (un coéquipier a été plus rapide) : l'instantané suivant montre ce qu'il a choisi.
    } catch {
      setSent(null)
      setError('Envoi impossible, réessaie.')
    }
  }

  return (
    <section className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl border-2 border-gold/70 bg-black/30 p-5 text-center" aria-label="Roue des jokers">
      {wheel.startedAt === null ? (
        mine && locked ? (
          <p className="text-xl">🔒 L&apos;animateur garde la main sur la roue.</p>
        ) : mine ? (
          <>
            <p className="text-sm tracking-[0.3em] text-gold-light">LE GRAND DILEMME</p>
            {face ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={face} alt="" className="max-h-56 w-auto max-w-full rounded-2xl border-2 border-gold/60 object-contain" />
            ) : (
              <SweatyMonkey className="h-40" />
            )}
            <div className="grid w-full grid-cols-2 gap-3">
              <RedButton label="Lancer la roue" busy={sent === 'spin'} disabled={sent !== null} onPress={() => void choose('spin')} />
              <RedButton label="Ranger la roue" busy={sent === 'close'} disabled={sent !== null} onPress={() => void choose('close')} />
            </div>
            <p className="text-sm text-cream/70">Le premier qui appuie décide pour l’équipe… et si tu la lances, ton nom s’affiche à la télé 😈</p>
          </>
        ) : (
          <p className="text-xl">🎡 L&apos;équipe {team ? <TeamName team={team} /> : '?'} va lancer la roue…</p>
        )
      ) : (
        <>
          {wheel.by ? <p className="text-lg">😈 Lancée par <span className="font-elegant font-bold italic text-gold-light">{wheel.by}</span></p> : null}
          {landed && seg ? (
            <>
              <p className="text-5xl" aria-hidden>{seg.emoji}</p>
              <p className="text-2xl font-bold">{seg.label}</p>
            </>
          ) : (
            <p className="font-elegant text-2xl italic text-cream/85">La roue tourne… regardez la télé !</p>
          )}
        </>
      )}
      {error ? <p role="alert" className="text-red-300">{error}</p> : null}
    </section>
  )
}

/** Gros bouton rouge posé sur sa feuille blanche. */
function RedButton({ label, busy, disabled, onPress }: { label: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      className={`group flex flex-col items-center gap-3 rounded-lg bg-[#f7f7f2] px-2 pb-3 pt-4 text-base font-black uppercase leading-tight text-[#2B0710] shadow-lg ${disabled && !busy ? 'opacity-40' : ''}`}
    >
      <span
        aria-hidden
        className={`h-24 w-24 rounded-full bg-[radial-gradient(circle_at_35%_28%,#ff8a80_0%,#e3201b_38%,#a30f0c_100%)] transition-transform ${busy ? 'translate-y-1.5 shadow-[0_2px_0_#6d0907]' : 'shadow-[0_9px_0_#6d0907] group-active:translate-y-1.5 group-active:shadow-[0_2px_0_#6d0907]'}`}
      />
      {label}
    </button>
  )
}
