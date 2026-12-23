'use client'

import { useEffect, useState } from 'react'
import { playButton, preloadAmbiance, usePicture } from '@/client/ambiance'
import { useRemaining } from '@/components/Countdown'
import { SweatyMonkey } from '@/components/theme/SweatyMonkey'
import { MiniWheel } from '@/components/JokerWheel'
import { TeamName } from '@/components/TeamName'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { wheelDiskSlot, wheelSlot } from '@/lib/ambiance'
import { DEFAULT_WHEEL, wheelSegments, wheelSpinMs, type WheelConfig } from '@/lib/wheel'

/**
 * Téléphone d'un joueur quand la roue est à l'écran : le grand dilemme pour son équipe,
 * lancer ou ranger (le premier qui appuie décide) ; l'autre équipe regarde.
 * À monter avec `key={wheel.spin}` : chaque roue repart d'un bouton neuf.
 */
export function WheelLauncher({ code, token, wheel, config = DEFAULT_WHEEL, waitsFor = [], locked, myTeamId, teams, demo = false }: {
  code: string
  token: string
  wheel: NonNullable<PublicSnapshot['wheel']>
  /** Réglages de l'Atelier (absents : la roue d'origine). */
  config?: WheelConfig
  /** Chacun son tour : coéquipiers qui la lancent avant lui (vide : il peut). */
  waitsFor?: string[]
  /** Téléphones bloqués par l'animateur : on regarde seulement. */
  locked: boolean
  myTeamId: string
  teams: TeamView[]
  /** Essai dans l'Atelier : les boutons s'enfoncent, rien n'est envoyé. */
  demo?: boolean
}) {
  const [sent, setSent] = useState<null | 'spin' | 'close' | 'respin'>(null)
  const [error, setError] = useState<string | null>(null)
  const left = useRemaining(wheel.startedAt !== null ? wheel.startedAt + wheelSpinMs(config) : null)
  const team = teams.find((t) => t.id === wheel.teamId)
  const mine = wheel.teamId === myTeamId
  const landed = wheel.startedAt !== null && left === 0
  const seg = wheel.segment === null ? undefined : wheelSegments(config)[wheel.segment]
  const caseId = seg?.case ?? null
  const { texts } = config
  // `undefined` : encore en chargement ; on laisse la place libre plutôt que de montrer une image de secours qui changerait.
  const dilemma = usePicture('dilemme')
  const culprit = usePicture('coupable')
  // La photo en grand ; sans elle, celle de la roue.
  const big = usePicture(caseId === null ? null : wheelSlot(caseId))
  const small = usePicture(caseId === null ? null : wheelDiskSlot(caseId))
  const casePhoto = big === null ? small : big

  // La photo de la case se charge pendant que la roue tourne, et elle seule.
  useEffect(() => { if (caseId) void preloadAmbiance([wheelSlot(caseId), wheelDiskSlot(caseId)]) }, [caseId])

  async function choose(choice: 'spin' | 'close' | 'respin') {
    setSent(choice)
    setError(null)
    navigator.vibrate?.([40, 40, 120])
    if (demo) {
      setTimeout(() => { setSent(null); playButton(false) }, 1200)
      return
    }
    try {
      const res = await fetch(`/api/games/${code}/wheel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, spin: wheel.spin, choice }),
      })
      if (!res.ok) throw new Error('wheel')
      // Trop tard (un coéquipier a été plus rapide) : l'instantané suivant montre ce qu'il a choisi.
      const { done } = (await res.json()) as { done: boolean }
      if (!done) setTimeout(() => setSent(null), 1500)
    } catch {
      setSent(null)
      playButton(false)
      setError('Envoi impossible, réessaie.')
    }
  }

  const choosing = wheel.startedAt === null && mine && !locked
  // Un seul cadre à l'écran : celui de la photo.
  return (
    <section
      className={`flex w-full flex-col items-center gap-[clamp(0.6rem,1.8dvh,1rem)] text-center ${choosing ? 'max-w-sm [@media(max-height:480px)]:max-w-xl [@media(max-height:480px)]:flex-row' : 'max-w-sm'}`}
      aria-label={config.title || 'Roue'}
    >
      {choosing ? (
        <>
          <div className="flex min-w-0 flex-col items-center gap-[clamp(0.5rem,1.6dvh,0.75rem)] [@media(max-height:480px)]:w-2/5">
            {texts.dilemma ? <p className="text-sm tracking-[0.3em] text-gold-light [@media(max-height:480px)]:text-xs [@media(max-height:480px)]:tracking-widest">{texts.dilemma}</p> : null}
            {dilemma ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={dilemma} alt="" className="tv-fade-in max-h-[min(16rem,32dvh)] w-auto max-w-full rounded-2xl border-2 border-gold/70 object-contain [@media(max-height:480px)]:max-h-[38dvh]" />
            ) : dilemma === null ? (
              <SweatyMonkey className="h-[min(10rem,24dvh)]" />
            ) : <span aria-hidden className="block h-[min(16rem,32dvh)] [@media(max-height:480px)]:h-[38dvh]" />}
          </div>
          <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
            <div className="grid w-full grid-cols-2 gap-3">
              <PushButton label={texts.spin} busy={sent === 'spin'} disabled={sent !== null || waitsFor.length > 0} onPress={() => void choose('spin')} />
              <PushButton label={texts.close} busy={sent === 'close'} disabled={sent !== null} onPress={() => void choose('close')} />
            </div>
            {waitsFor.length > 0 ? (
              <p className="text-sm text-cream/85">{texts.wait} <span className="font-elegant font-bold italic text-gold-light">{waitsFor.join(', ')}</span></p>
            ) : null}
          </div>
        </>
      ) : wheel.startedAt === null ? (
        <p className="text-xl">{mine ? texts.locked : <><MiniWheel config={config} className="w-10 align-middle" /> L&apos;équipe {team ? <TeamName team={team} /> : '?'} {texts.others}</>}</p>
      ) : (
        <>
          {wheel.by ? (
            <p className="flex max-w-full items-center gap-3 text-xl">
              {culprit ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={culprit} alt="" className="h-16 w-auto max-w-24 shrink-0 rounded-lg object-contain" />
              ) : <span aria-hidden className="inline-block min-w-12 text-4xl leading-none">{culprit === null ? '😈' : '\u00a0'}</span>}
              {texts.culprit ? <span>{texts.culprit}</span> : null}
              <span className="min-w-0 break-words font-elegant text-2xl font-bold italic leading-tight text-gold-light">{wheel.by}</span>
            </p>
          ) : null}
          {landed && seg ? (
            <>
              {casePhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={casePhoto} alt="" className="wheel-pop max-h-[min(22rem,46dvh)] w-auto max-w-full rounded-2xl border-2 border-gold/70 object-contain" />
              ) : casePhoto === null ? <p className="wheel-pop text-6xl" aria-hidden>{seg.emoji}</p> : <span aria-hidden className="block h-[min(22rem,46dvh)]" />}
              <p className="text-balance text-2xl font-bold">{seg.label.replace(' !', '\u00a0!')}</p>
              {seg.detail ? <p className="text-base text-cream/80">{seg.detail}</p> : null}
              {/* Case Relance : l'équipe la relance elle-même, tout de suite (sans attendre l'animateur). */}
              {seg.effect.kind === 'respin' && mine && !locked ? (
                <div className="w-1/2 min-w-36">
                  <PushButton label="Relancer la roue" busy={sent === 'respin'} disabled={sent !== null} onPress={() => void choose('respin')} />
                </div>
              ) : null}
            </>
          ) : texts.watch ? (
            <p className="font-elegant text-2xl italic text-cream/85">{texts.watch}</p>
          ) : null}
        </>
      )}
      {error ? <p role="alert" className="text-red-300">{error}</p> : null}
    </section>
  )
}

const SCREWS = ['left-1.5 top-1.5 rotate-12', 'right-1.5 top-1.5 -rotate-45', 'left-1.5 bottom-1.5 rotate-90', 'right-1.5 bottom-1.5 rotate-[30deg]']

/**
 * Vrai bouton poussoir : capot rouge bombé dans son logement d'acier. Il s'enfonce sous le doigt (clac, vibration),
 * reste enfoncé et allumé pendant l'envoi, et remonte si l'envoi échoue. Il suit la taille du téléphone.
 */
function PushButton({ label, busy, disabled, onPress }: { label: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  const [held, setHeld] = useState(false)
  const down = held || busy
  const release = () => {
    if (!held) return
    setHeld(false)
    if (!busy) playButton(false)
  }
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={busy}
      onPointerDown={() => { if (!disabled) { setHeld(true); playButton(true); navigator.vibrate?.(25) } }}
      onPointerUp={() => setHeld(false)}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={onPress}
      className={`relative flex touch-manipulation select-none flex-col items-center gap-[clamp(0.35rem,1.2dvh,0.6rem)] rounded-2xl border border-white/50 bg-[linear-gradient(160deg,#f4f6f8_0%,#b9bec6_32%,#e6e9ec_52%,#8b919b_100%)] px-2 pb-2 pt-[clamp(0.6rem,1.8dvh,0.9rem)] shadow-[0_6px_14px_rgba(0,0,0,0.55),inset_0_1px_0_#fff,inset_0_-2px_3px_rgba(0,0,0,0.35)] transition-[opacity,filter] ${disabled && !busy ? 'opacity-45 saturate-50' : ''}`}
    >
      {SCREWS.map((at) => (
        <span key={at} aria-hidden className={`absolute size-2 rounded-full bg-[linear-gradient(90deg,#8d939c_42%,#3c4046_42%,#3c4046_58%,#c6cad0_58%)] shadow-[inset_0_0_1px_#222] ${at}`} />
      ))}
      {/* Logement noir, puis le flanc du capot, puis le capot. */}
      <span aria-hidden className="flex rounded-full bg-[radial-gradient(circle,#111_60%,#34373d_100%)] p-[7px] shadow-[0_1px_0_rgba(255,255,255,0.8),inset_0_3px_6px_#000]">
        <span className="block size-[clamp(2.9rem,min(16.5vw,9.5dvh),4.25rem)] rounded-full bg-[#5e0605]">
          <span
            className={`block size-full rounded-full transition-[translate,box-shadow] duration-75 ease-out ${down
              ? `translate-y-0 bg-[radial-gradient(circle_at_50%_42%,#ffb3a2_0%,#ff3b26_45%,#b3120d_100%)] ${busy ? 'animate-pulse shadow-[0_0_22px_6px_rgba(255,70,50,0.85)]' : 'shadow-[inset_0_5px_9px_rgba(70,0,0,0.75)]'}`
              : '-translate-y-[9px] bg-[radial-gradient(circle_at_36%_24%,#ffc2b8_0%,#f04a3c_20%,#d81c15_52%,#930d0a_100%)] shadow-[0_2px_0_#8a0c09,0_5px_0_#740806,0_9px_0_#5e0605,0_13px_9px_rgba(0,0,0,0.65),inset_0_-4px_7px_rgba(70,0,0,0.45)]'}`}
          />
        </span>
      </span>
      <span className="flex min-h-[2.3em] w-full items-center justify-center rounded-md bg-[#1b1d21] px-1 py-1 text-[clamp(0.7rem,3.3vw,0.85rem)] font-black uppercase leading-tight text-[#f7f2e4] shadow-[inset_0_1px_3px_#000,0_1px_0_rgba(255,255,255,0.7)]">
        {label}
      </span>
    </button>
  )
}
