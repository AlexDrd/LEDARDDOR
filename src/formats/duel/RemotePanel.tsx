'use client'

import { useEffect, useState } from 'react'
import type { HostSnapshot } from '@/engine/snapshot'
import { decisiveElimination, duelControls } from './view-logic'
import { textOn } from '@/lib/team-colors'
import { useRemaining } from '@/components/Countdown'

export type DuelCommand =
  | { type: 'duelJudge'; ok: boolean; face?: number; teamId?: string; expected: number }
  | { type: 'duelUndo'; expected: number }
  | { type: 'duelTimer'; expected: number; on: boolean }
  | { type: 'duelAddWords'; expected: number; words: number }
  | { type: 'calcPhones'; on: boolean }
  | { type: 'next' }

const KEY = 'duel'
const CONFIRM_MS = 4000
const btn = 'min-h-16 rounded-2xl text-xl font-bold disabled:opacity-40 active:brightness-90'

/**
 * Orthographe, égalité : ajoute 5 mots plus difficiles à la fin de la liste. Commande à part (clé dédiée) :
 * elle ne change pas le nombre de jugements, les boutons ✅/❌ ne doivent pas rester bloqués.
 */
function AddWords({ expected, words, run, label = '➕ Ajouter 5 mots plus difficiles' }: {
  expected: number; words: number; run: (key: string, cmd: DuelCommand) => Promise<boolean>; label?: string
}) {
  const [busy, setBusy] = useState(false)
  if (words >= 60) return null
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => { setBusy(true); void run('duelAddWords', { type: 'duelAddWords', expected, words }).finally(() => setBusy(false)) }}
      className="min-h-12 rounded-2xl border-2 border-gold/60 bg-black/30 text-lg font-bold text-gold-light disabled:opacity-40"
    >
      {busy ? 'Ajout…' : label}
    </button>
  )
}

/** Calcul mental : qui répond, et comment. Visible dès l'annonce du jeu, réglage gardé pour les calculs suivants. */
export function CalcPhonesSwitch({ snapshot, busy, run }: {
  snapshot: HostSnapshot; busy: string | null; run: (key: string, cmd: DuelCommand) => Promise<boolean>
}) {
  const cur = snapshot.current
  const calc = cur?.intro ? cur.intro.format === 'duel' && cur.intro.variant === 'calcul' : cur?.view?.format === 'duel' && cur.view.data.variant === 'calcul'
  if (snapshot.phase !== 'playing' || !calc || cur?.round?.status === 'closed') return null
  const on = !!snapshot.calcPhones
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy === 'calcPhones'}
      onClick={() => void run('calcPhones', { type: 'calcPhones', on: !on })}
      className={`flex min-h-16 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-2 text-left disabled:opacity-40 ${on ? 'border-gold bg-gold/15' : 'border-gold/30 bg-black/25'}`}
    >
      <span>
        <span className="block text-lg font-bold leading-tight">📱 Réponses sur les téléphones</span>
        <span className="text-xs text-cream/70">{on ? 'La première bonne réponse marque le point toute seule.' : 'À l’oral : tu désignes l’équipe qui a trouvé.'}</span>
      </span>
      <span aria-hidden className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 ring-1 ring-gold/70 transition-colors ${on ? 'bg-gold' : 'bg-black/40'}`}>
        <span className={`h-6 w-6 rounded-full bg-cream shadow transition-transform ${on ? 'translate-x-6' : ''}`} />
      </span>
    </button>
  )
}

/** Définition du mot en cours, repliée : un appui l'affiche (pour l'animateur seul). */
function Definition({ text }: { text: string | null }) {
  const [open, setOpen] = useState(false)
  if (!text) return <span className="text-xs opacity-50">Pas de définition dans l&apos;atelier</span>
  return open ? (
    <button type="button" onClick={() => setOpen(false)} className="mt-1 rounded-xl bg-velvet/10 px-3 py-2 text-left text-base font-semibold leading-snug">
      📖 {text}
    </button>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="mt-1 rounded-full border border-velvet/30 px-3 py-1 text-sm font-bold">
      📖 Définition
    </button>
  )
}

/** « Au tour de » + l'équipe dans sa couleur, bien visible d'un coup d'œil. */
function TurnBadge({ team }: { team?: { name: string; color: string } }) {
  if (!team) return null
  return (
    <p className="flex items-center gap-2 text-lg font-bold">
      Au tour de
      <span className="rounded-full px-3 py-0.5 text-xl font-black" style={{ backgroundColor: team.color, color: textOn(team.color) }}>{team.name}</span>
    </p>
  )
}

export function RemotePanel({ snapshot, busy, run, onPending }: {
  snapshot: HostSnapshot
  busy: string | null
  run: (key: string, cmd: DuelCommand) => Promise<boolean>
  /** Vrai tant qu'une commande du duel est en vol (la navigation est alors bloquée). */
  onPending?: (pending: boolean) => void
}) {
  const itemId = snapshot.current?.itemId ?? null
  // Dernier envoi (élément + `expected`) : les boutons restent bloqués tant que l'instantané ne l'a pas fait avancer.
  const [sentToken, setSentToken] = useState<{ itemId: string | null; expected: number } | null>(null)
  // Confirmation d'annulation, valable pour un seul `expected` et 4 s.
  const [confirmFor, setConfirmFor] = useState<{ expected: number; what: string } | null>(null)
  const sent = sentToken && sentToken.itemId === itemId ? sentToken.expected : null

  useEffect(() => {
    if (confirmFor === null) return
    const id = setTimeout(() => setConfirmFor(null), CONFIRM_MS)
    return () => clearTimeout(id)
  }, [confirmFor])

  const round = snapshot.current?.kind === 'question' ? snapshot.current.round : null
  const duel = round?.duel
  // Chrono de 10 s : secondes restantes (hook appelé avant tout retour anticipé).
  const left = useRemaining(duel?.timer ?? null)
  const host = snapshot.duel
  // Dès que `expected` change, le jeton est périmé (sinon un jugement suivi d'une annulation resterait bloqué).
  if (sentToken && host && (sentToken.itemId !== itemId || sentToken.expected !== host.expected)) setSentToken(null)
  if (!round || !duel || !host) return null

  const name = (id: string | null) => snapshot.teams.find((t) => t.id === id)?.name ?? '?'
  const ctl = duelControls({ status: round.status, expected: host.expected, sent, busy: busy === KEY })

  if (!ctl.visible) {
    const winner = duel.winnerTeamId
    return (
      <section className="rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Duel">
        <p className="text-2xl font-bold">{winner ? `L'équipe ${name(winner)} remporte le duel` : 'Pas de gagnant'}</p>
      </section>
    )
  }

  const expected = host.expected
  const send = (cmd: DuelCommand) => {
    setSentToken({ itemId, expected })
    setConfirmFor(null)
    onPending?.(true)
    // En cas d'échec, réactiver les boutons pour permettre de réessayer.
    void run(KEY, cmd).then((ok) => { if (!ok) setSentToken(null) }).finally(() => onPending?.(false))
  }
  const confirming = confirmFor?.expected === expected && confirmFor.what === 'undo'
  // ❌ qui laisserait une seule équipe en vie : second appui nécessaire.
  const decisive = decisiveElimination(duel, false)
  const failing = decisive !== null && confirmFor?.expected === expected && confirmFor.what === 'fail'
  const fail = () => {
    if (decisive !== null && !failing) setConfirmFor({ expected, what: 'fail' })
    else send({ type: 'duelJudge', ok: false, expected })
  }
  const failLabel = (base: string) => (failing ? `Confirmer : l’équipe ${name(decisive)} serait éliminée ?` : base)
  const faces = host.faces ? [...host.faces].sort((a, b) => a.name.localeCompare(b.name, 'fr')) : null
  const allCited = !!faces && faces.every((f) => f.cited)
  const turnName = name(duel.turnTeamId)
  // Le chrono ne change pas `expected` : envoi direct, sans bloquer les boutons de jugement.
  const timer = (on: boolean) => { setConfirmFor(null); void run(KEY, { type: 'duelTimer', expected, on }) }
  const timerBlock = duel.timer && left === 0 ? (
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-red-400 bg-red-950/60 p-3">
      <p className="text-center text-xl font-bold">⏱ Temps écoulé : {turnName} a perdu ?</p>
      <div className="flex gap-2">
        <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: false, expected })} className={`${btn} flex-1 bg-red-700 px-2 text-lg`}>
          ❌ Oui, éliminée
        </button>
        <button type="button" disabled={!ctl.canJudge} onClick={() => timer(false)} className={`${btn} flex-1 border-2 border-white/40 px-2 text-lg`}>
          Non, réponse à temps
        </button>
      </div>
    </div>
  ) : duel.timer ? (
    <div className="flex items-center gap-3 rounded-2xl bg-black/30 p-3">
      <span className="gold-text font-display text-4xl font-black tabular-nums">{left} s</span>
      <span className="flex-1 text-base text-cream/80">pour {turnName}</span>
      <button type="button" disabled={!ctl.canJudge} onClick={() => timer(false)} className="rounded-xl border border-white/40 px-3 py-2 text-sm font-bold">
        Arrêter
      </button>
    </div>
  ) : (
    <button type="button" disabled={!ctl.canJudge} onClick={() => timer(true)} className={`${btn} min-h-12 border-2 border-gold/60 bg-black/30 text-lg text-gold-light`}>
      ⏱ Chrono 10 s
    </button>
  )

  if (host.kind === 'race') {
    const alive = duel.teams.filter((t) => t.alive)
    // `lives` = bonnes réponses pour gagner ; le point qui fait gagner demande un second appui.
    const target = duel.teams[0]?.lives ?? 1
    const score = (teamId: string) => duel.teams.find((t) => t.teamId === teamId)?.found ?? 0
    const decisiveFor = (teamId: string) => score(teamId) + 1 >= target
    const found = (teamId: string) => {
      const what = `team:${teamId}`
      if (decisiveFor(teamId) && !(confirmFor?.expected === expected && confirmFor.what === what)) setConfirmFor({ expected, what })
      else send({ type: 'duelJudge', ok: true, teamId, expected })
    }
    return (
      <section className="flex flex-col gap-3 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Duel">
        <p className="text-sm tracking-[0.3em] text-gold-light">CALCUL MENTAL · LE PLUS RAPIDE</p>
        {duel.exhausted ? (
          <>
            <p className="rounded-xl bg-black/30 p-3 text-lg">Plus de calculs et égalité : ajoute un calcul décisif (ou passe à l&apos;étape suivante).</p>
            {round.status === 'open' && !duel.winnerTeamId && host.words !== undefined
              ? <AddWords expected={expected} words={host.words} run={run} label="➕ Calcul décisif" /> : null}
          </>
        ) : (
          <>
            {host.prompt ? <p className="whitespace-pre-line break-words text-center text-4xl font-bold">{host.prompt}</p> : null}
            <p className="text-center text-sm text-cream/70">{duel.phones ? <>Les joueurs répondent sur leur téléphone. Tu peux aussi désigner l&apos;équipe toi-même.</> : <>Qui a trouvé en premier ? Un point pour elle ; la première à {target} gagne.</>}</p>
            <div className="grid grid-cols-2 gap-3">
              {alive.map((t) => {
                const team = snapshot.teams.find((x) => x.id === t.teamId)
                const color = team?.color ?? '#888'
                const asking = confirmFor?.expected === expected && confirmFor.what === `team:${t.teamId}`
                return (
                  <button
                    key={t.teamId}
                    type="button"
                    disabled={!ctl.canJudge}
                    onClick={() => found(t.teamId)}
                    className={`${btn} px-2`}
                    style={{ backgroundColor: color, color: textOn(color) }}
                  >
                    {asking ? `Confirmer : ${name(t.teamId)} gagne le duel ?` : `${name(t.teamId)} a trouvé (${score(t.teamId)}/${target})`}
                  </button>
                )
              })}
            </div>
            <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: false, expected })} className={`${btn} border-2 border-white/30 bg-black/30`}>
              Personne n&apos;a trouvé
            </button>
          </>
        )}
        <button
          type="button"
          disabled={!ctl.canUndo}
          onClick={() => (confirming ? send({ type: 'duelUndo', expected }) : setConfirmFor({ expected, what: 'undo' }))}
          className="min-h-14 rounded-2xl border-2 border-white/40 text-lg font-bold disabled:opacity-40"
        >
          {confirming ? 'Confirmer l’annulation ?' : 'Annuler le dernier jugement'}
        </button>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/30 bg-black/25 p-4" aria-label="Duel">
      <TurnBadge team={snapshot.teams.find((t) => t.id === duel.turnTeamId)} />

      {faces ? null : timerBlock}

      {duel.exhausted ? (
        <>
          <p className="rounded-xl bg-black/30 p-3 text-lg">Plus d&apos;items : termine le duel ou corrige les scores à la main.</p>
          {host.kind === 'list' && round.status === 'open' && !duel.winnerTeamId && host.words !== undefined
            ? <AddWords expected={expected} words={host.words} run={run} /> : null}
        </>
      ) : faces ? (
        <>
          {allCited ? <p className="rounded-xl bg-black/30 p-3 text-lg">Les deux équipes ont tout trouvé : égalité ! Termine le duel pour tout révéler (aucun point, ou un bonus à la main).</p> : null}
          {/* Toujours à portée de pouce : chrono et ❌ restent collés en haut pendant qu'on parcourt les noms. */}
          <div className={`sticky top-20 z-10 -mx-1 grid gap-2 rounded-2xl bg-velvet/95 p-1 backdrop-blur ${duel.timer ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {timerBlock}
            <button type="button" disabled={!ctl.canJudge} onClick={fail} className={`${btn} min-h-12 bg-red-700 px-2 text-lg leading-tight`}>
              {failLabel('❌ Raté')}
            </button>
          </div>
          {/* Un appui sur un nom le valide (affiché à l'écran, grisé ici) ; le dernier validé porte « Annuler ».
              Trois colonnes serrées : les 20 visages tiennent sur un écran de téléphone, sans faire défiler. */}
          <ul className="grid grid-cols-3 gap-1">
            {faces.map((f) => (
              <li key={f.index} className="contents">
                {!f.cited ? (
                  <button
                    type="button"
                    disabled={!ctl.canJudge}
                    onClick={() => send({ type: 'duelJudge', ok: true, face: f.index, expected })}
                    className="min-h-10 min-w-0 rounded-lg bg-cream px-1.5 py-1 text-left text-[13px] font-bold leading-tight text-velvet active:bg-emerald-200 disabled:opacity-40"
                  >
                    <span className="line-clamp-2 break-words">{f.name}</span>
                  </button>
                ) : host.lastFace === f.index ? (
                  <button
                    type="button"
                    disabled={!ctl.canUndo}
                    onClick={() => send({ type: 'duelUndo', expected })}
                    className="flex min-h-10 min-w-0 flex-col justify-center rounded-lg border-2 border-gold/70 bg-black/30 px-1.5 py-0.5 text-left leading-tight disabled:opacity-40"
                  >
                    <span className="truncate text-[11px] text-cream/50 line-through">{f.name}</span>
                    <span className="text-xs font-bold text-gold-light">↺ Annuler</span>
                  </button>
                ) : (
                  <span className="flex min-h-10 min-w-0 items-center rounded-lg bg-white/5 px-1.5 py-1 text-[13px] font-bold leading-tight text-cream/35 line-through">
                    <span className="line-clamp-2 break-words">{f.name}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {host.prompt ? (
            <div className="flex flex-col items-center gap-1 rounded-2xl bg-cream px-3 py-3 text-velvet">
              <span className="text-xs font-bold tracking-[0.3em] opacity-60">MOT {(host.played?.length ?? 0) + 1}</span>
              <p className="whitespace-pre-line break-words text-center text-4xl font-black">{host.prompt}</p>
              <Definition key={expected} text={host.hint ?? null} />
            </div>
          ) : null}
          <div className="flex gap-3">
            <button type="button" disabled={!ctl.canJudge} onClick={() => send({ type: 'duelJudge', ok: true, expected })} className={`${btn} flex-1 bg-emerald-700`}>
              ✅ Bien écrit
            </button>
            <button type="button" disabled={!ctl.canJudge} onClick={fail} className={`${btn} flex-1 bg-red-700`}>
              {failLabel('❌ Faute')}
            </button>
          </div>
          {host.upcoming?.length ? (
            <p className="truncate text-sm text-cream/50">Ensuite : {host.upcoming.join(' · ')}</p>
          ) : null}
          {round.status === 'open' && !duel.winnerTeamId && host.words !== undefined
            ? <AddWords expected={expected} words={host.words} run={run} /> : null}
          {host.played?.length ? (
            <ol className="flex flex-col gap-1" aria-label="Mots déjà joués">
              {[...host.played].reverse().map((w, k) => {
                const team = snapshot.teams.find((t) => t.id === w.teamId)
                return (
                  <li key={host.played!.length - k} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${w.ok ? 'bg-white/5' : 'bg-red-950/50'}`}>
                    <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: team?.color ?? '#888' }} />
                    <span className={`min-w-0 flex-1 truncate font-bold ${w.ok ? '' : 'text-red-200 line-through'}`}>{w.text}</span>
                    <span className="shrink-0 truncate text-xs text-cream/60">{team?.name ?? '?'}</span>
                    <span className="shrink-0" aria-label={w.ok ? 'bien écrit' : 'faute'}>{w.ok ? '✅' : '❌'}</span>
                  </li>
                )
              })}
            </ol>
          ) : null}
        </>
      )}

      <button
        type="button"
        disabled={busy === KEY}
        onClick={() => {
          if (confirmFor?.expected === expected && confirmFor.what === 'end') {
            setConfirmFor(null)
            void run(KEY, { type: 'next' })
          } else setConfirmFor({ expected, what: 'end' })
        }}
        className="min-h-14 rounded-2xl border-2 border-gold/60 text-lg font-bold text-gold-light disabled:opacity-40"
      >
        {confirmFor?.expected === expected && confirmFor.what === 'end' ? 'Confirmer : terminer sans perdant ?' : 'C’est terminé : tout révéler'}
      </button>

      <button
        type="button"
        disabled={!ctl.canUndo}
        onClick={() => (confirming ? send({ type: 'duelUndo', expected }) : setConfirmFor({ expected, what: 'undo' }))}
        className="min-h-14 rounded-2xl border-2 border-white/40 text-lg font-bold disabled:opacity-40"
      >
        {confirming ? 'Confirmer l’annulation ?' : 'Annuler le dernier jugement'}
      </button>
    </section>
  )
}
