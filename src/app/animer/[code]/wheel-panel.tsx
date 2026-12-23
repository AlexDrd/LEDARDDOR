'use client'

import { useEffect, useRef, useState } from 'react'
import { useRemaining } from '@/components/Countdown'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'
import { ambianceUrl } from '@/client/ambiance'
import { soundVolume, wheelDefaultSound, wheelDiskSlot, wheelSlot, wheelSoundSlot, type AmbianceVersions } from '@/lib/ambiance'
import { VolumeButtons } from './volume-buttons'
import { textOn } from '@/lib/team-colors'
import { DEFAULT_WHEEL, KEEP_TEXT, keepOf, wheelLegend, wheelScoreChanges, wheelSegments, wheelSpinMs, type WheelCase } from '@/lib/wheel'

export type WheelCommand =
  | { type: 'wheelOpen'; teamId: string }
  | { type: 'wheelShow' }
  | { type: 'wheelSpin'; spin: number }
  | { type: 'wheelRespin'; spin: number }
  | { type: 'wheelApply'; spin: number }
  | { type: 'wheelClose' }
  | { type: 'wheelLock'; locked: boolean }
  | { type: 'heldRemove'; id: number }
  | { type: 'wheelSound'; case?: string | null }
  | { type: 'soundVolume'; volume: number }

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Sons mis en ligne dans l'Atelier. `undefined` : pas encore su ; `null` : liste introuvable. */
function useSounds(): AmbianceVersions | null | undefined {
  const [sounds, setSounds] = useState<AmbianceVersions | null>()
  useEffect(() => {
    let gone = false
    fetch('/api/ambiance', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<AmbianceVersions>) : null), () => null)
      .then((v) => { if (!gone) setSounds(v) })
    return () => { gone = true }
  }, [])
  return sounds
}

/** Cases qui ont quelque chose à faire entendre ; celles qui n'ont que le son de remplacement n'y sont qu'une fois. */
function audibleCases(cases: WheelCase[], sounds: AmbianceVersions | null | undefined): WheelCase[] {
  const own = (c: WheelCase) => sounds?.[wheelSoundSlot(c.id)] !== undefined
  const spare = cases.find((c) => !own(c) && wheelDefaultSound(c.effect) !== null)
  return cases.filter((c) => own(c) || c === spare)
}

/** Image de la case, celle de la roue d'abord ; sans image, son emoji. */
function CasePicture({ of, versions }: { of: WheelCase; versions: AmbianceVersions | null | undefined }) {
  const slot = [wheelDiskSlot(of.id), wheelSlot(of.id)].find((s) => versions?.[s] !== undefined)
  return (
    <span aria-hidden className="flex h-14 max-w-full items-center justify-center text-4xl leading-none">
      {slot ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ambianceUrl(slot, versions![slot]!)} alt="" className="h-full w-auto max-w-full rounded-lg object-contain" />
      ) : of.emoji}
    </span>
  )
}

/** Table à sons : tant que la roue est à la télé, l'animateur y joue le son de n'importe quelle case. */
function Soundboard({ cases, busy, run }: { cases: WheelCase[]; busy: boolean; run: (key: string, cmd: WheelCommand) => Promise<boolean> }) {
  const sounds = useSounds()
  const list = sounds === undefined ? [] : audibleCases(cases, sounds)
  if (list.length === 0) return null
  const press = (id: string | null) => { navigator.vibrate?.(40); void run('wheelSound', { type: 'wheelSound', case: id }) }
  const key = 'flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 active:scale-95 disabled:opacity-60'
  return (
    <div role="group" aria-label="Table à sons">
      <p className="pb-1.5 text-sm font-bold text-gold-light">🔊 Les sons de la roue, à la télé</p>
      <div className="grid grid-cols-3 gap-1.5">
        {list.map((c) => (
          <button key={c.id} type="button" disabled={busy} onClick={() => press(c.id)} className={`${key} border-gold/40 bg-black/30`}>
            <CasePicture of={c} versions={sounds} />
            <span className="line-clamp-2 max-w-full break-words text-xs font-bold leading-tight text-cream">{c.label}</span>
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => press(null)} className={`${key} border-red-300/60 bg-red-950/40`}>
          <span aria-hidden className="flex h-14 items-center text-4xl leading-none">⏹️</span>
          <span className="text-xs font-bold leading-tight text-red-200">Couper</span>
        </button>
      </div>
    </div>
  )
}

/** Les joueurs veulent réentendre : rejoue sur la télé le son de la dernière case sortie (caché si elle n'en a pas). */
function ReplaySound({ last, label, busy, onPress }: { last: WheelCase; label: string; busy: boolean; onPress: () => void }) {
  const slot = wheelSoundSlot(last.id)
  const silent = wheelDefaultSound(last.effect) === null
  // Liste introuvable : le bouton reste, au pire la télé ne dit rien.
  const sounds = useSounds()
  if (silent && (sounds === undefined || (sounds && sounds[slot] === undefined))) return null
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => { navigator.vibrate?.(40); onPress() }}
      className="min-h-14 rounded-2xl border-2 border-gold/70 bg-black/30 px-3 text-lg font-bold text-gold-light disabled:opacity-40 active:scale-95"
    >
      🔊 {label}
    </button>
  )
}

/** Barre du bas, toujours sous le pouce : dès que la roue s'arrête et tant qu'elle est à l'écran, rejouer le son de la case. */
export function WheelReplay({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'wheel' | 'wheelConfig' | 'wheelLast'>
  busy: string | null
  run: (key: string, cmd: WheelCommand) => Promise<boolean>
}) {
  const { wheel } = snapshot
  const config = snapshot.wheelConfig ?? DEFAULT_WHEEL
  const left = useRemaining(wheel?.startedAt != null ? wheel.startedAt + wheelSpinMs(config) : null)
  const last = config.cases.find((c) => c.id === snapshot.wheelLast)
  if (!wheel || wheel.segment === null || left !== 0 || !last) return null
  return <ReplaySound key={last.id} last={last} label="Rejouer le son" busy={busy === 'wheelSound'} onPress={() => void run('wheelSound', { type: 'wheelSound' })} />
}

/**
 * Télécommande : afficher la roue des jokers pour une équipe (le temps de l'annoncer), la lancer,
 * puis appliquer la case, relancer ou ranger la roue.
 */
export function WheelPanel({ snapshot, busy, run }: {
  snapshot: Pick<PublicSnapshot, 'phase' | 'wheel' | 'wheelSpins' | 'wheelConfig' | 'wheelLocked' | 'wheelReady' | 'held' | 'wheelLast' | 'ambiance' | 'teams'>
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

  const last = config.cases.find((c) => c.id === snapshot.wheelLast)

  const soundboard = <Soundboard cases={config.cases} busy={busy === 'wheelSound'} run={run} />

  const held = (snapshot.held ?? []).length === 0 ? null : (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold text-gold-light">🎒 Bonus gardés (l’appli les applique toute seule)</p>
      <ul className="flex flex-col gap-1.5">
        {snapshot.held!.map((h) => (
          <li key={h.id} className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm leading-snug ${h.now ? 'bg-gold/25 ring-1 ring-gold-light' : 'bg-black/30'}`}>
            <span aria-hidden>{h.emoji}</span>
            <span className="min-w-0 flex-1">
              <b>{name(h.teamId)}</b> · {KEEP_TEXT[h.keep].what}
              <span className="block text-xs text-cream/70">{h.now ? 'En cours' : h.game ? `${KEEP_TEXT[h.keep].when} : ${h.game}` : 'rien à venir pour s’en servir'}</span>
            </span>
            <button
              type="button"
              disabled={busy === 'heldRemove'}
              aria-label={`Retirer « ${KEEP_TEXT[h.keep].what} » à ${name(h.teamId)}`}
              onClick={() => { if (window.confirm(`Retirer « ${KEEP_TEXT[h.keep].what} » à ${name(h.teamId)} ?`)) void run('heldRemove', { type: 'heldRemove', id: h.id }) }}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 text-lg font-bold text-gold-light disabled:opacity-40"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  // Avant la première question, la roue se présente : elle ne se lance pas, et les joueurs ne peuvent pas la faire venir.
  const present = wheel?.show || (!wheel && !snapshot.wheelReady) ? (
    <button
      type="button"
      disabled={off}
      onClick={() => void run('wheel', { type: wheel ? 'wheelClose' : 'wheelShow' })}
      className={`min-h-16 rounded-2xl px-3 text-xl font-bold disabled:opacity-40 active:brightness-90 ${wheel ? 'border-2 border-gold/70 text-gold-light' : 'gold-button'}`}
    >
      {wheel ? 'Ranger la roue' : '🎡 Présenter la roue'}
    </button>
  ) : null
  if (present && (wheel || snapshot.phase === 'lobby')) {
    return (
      <section className={card} aria-label="Roue des jokers">
        <p className="text-sm tracking-[0.3em] text-gold-light">🎡 ROUE DES JOKERS</p>
        {present}
        <p className="text-sm text-cream/70">{wheel ? 'Elle est à la télé, immobile. Elle se range aussi quand tu passes à la suite.' : 'La montre à la télé, sans la lancer. Les joueurs pourront l’invoquer à l’annonce de chaque jeu, à partir du deuxième.'}</p>
        {wheel ? soundboard : null}
      </section>
    )
  }

  if (!wheel) {
    const open = (t: TeamView) => {
      const used = snapshot.wheelSpins[t.id] ?? 0
      if (used >= config.spins && !window.confirm(`${t.name} a déjà utilisé ${config.spins > 1 ? `ses ${config.spins} tours` : 'son tour'}. Afficher la roue quand même ?`)) return
      void run('wheel', { type: 'wheelOpen', teamId: t.id })
    }
    return (
      <section className={card} aria-label="Roue des jokers">
        <p className="text-sm tracking-[0.3em] text-gold-light">🎡 ROUE DES JOKERS</p>
        {present}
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
        <p className="text-xs text-cream/60">{snapshot.wheelReady ? 'Affiche la roue sur la télé, sans la lancer. Les joueurs peuvent l’invoquer à l’annonce de chaque jeu, avant qu’il commence.' : 'Les joueurs pourront l’invoquer à l’annonce de chaque jeu, à partir du deuxième. D’ici là, toi seul peux la montrer ou l’ouvrir pour une équipe.'}</p>
        {held}
        {last ? <ReplaySound key={last.id} last={last} label={`Rejouer « ${last.label} »`} busy={busy === 'wheelSound'} onPress={() => void run('wheelSound', { type: 'wheelSound' })} /> : null}
        {lock}
      </section>
    )
  }

  const seg = wheel.segment === null ? undefined : wheelSegments(config)[wheel.segment]
  const idle = wheel.startedAt === null
  const spinning = !idle && (left === null || left > 0)
  const keep = seg ? keepOf(seg.case, seg.effect) : null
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
          <div>
            <p className="pb-1 text-center text-xs text-cream/60">Volume des sons de la télé</p>
            <VolumeButtons what="tous les sons" volume={soundVolume(snapshot.ambiance)} busy={busy === 'soundVolume'} onChange={(volume) => run('soundVolume', { type: 'soundVolume', volume })} />
          </div>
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
          {seg.effect.kind === 'respin' && !locked ? <p className="text-center text-xs text-cream/60">L’équipe peut aussi la relancer tout de suite depuis ses téléphones.</p> : null}
          {keep ? (
            <p className="rounded-xl bg-black/30 p-2 text-base font-bold">
              {wheel.applied ? '✓ Gardé : ' : 'Enregistrement… '}{KEEP_TEXT[keep].what.toLowerCase()} {KEEP_TEXT[keep].when}
              <span className="block text-xs font-normal text-cream/60">L’appli l’applique toute seule, et l’équipe le voit sur ses téléphones.</span>
            </p>
          ) : seg.effect.kind === 'note' && seg.tone !== 'neutral' ? (
            <p className="rounded-xl bg-black/30 p-2 text-sm text-cream/70">Rien d’automatique : à toi de jouer.</p>
          ) : null}
        </>
      )}
      {soundboard}
      <details className="rounded-xl bg-black/20 px-3 py-2" open={idle && config.secret === false}>
        <summary className="cursor-pointer text-sm font-bold text-gold-light">{config.secret !== false ? '🤫 Pour toi seul : ce que fait chaque case' : '📜 À lire : les cases de la roue'}</summary>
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
