'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { OrganizerMenu } from '@/components/OrganizerMenu'

/** Invités fictifs, dans l'ordre d'arrivée. */
const GUESTS = [
  'Tonton Gégé',
  'Mamie Turbo',
  'Le Cousin',
  'Kevin du 3e',
  'Tata Josette',
  'Le Voisin',
  'Bébé Requin',
  'Papy Disco',
  'La Stagiaire',
  'Monsieur Météo',
  'Jean-Mi',
  'Le Mystère',
]

const MAX = GUESTS.length

const seatKey = (code: string, seat: number) => `ledarddor:player:${code}:${seat}`

/**
 * Garantit un jeton valide pour ce siège : on garde celui du navigateur s'il est encore reconnu,
 * sinon l'animateur fait entrer l'invité (possible même partie lancée).
 */
function ensureSeat(code: string, seat: number, nickname: string): Promise<void> {
  // Une seule préparation à la fois par siège (le double effet du mode strict créerait deux invités).
  const key = seatKey(code, seat)
  let job = inflight.get(key)
  if (!job) {
    job = prepareSeat(code, key, nickname).finally(() => inflight.delete(key))
    inflight.set(key, job)
  }
  return job
}

const inflight = new Map<string, Promise<void>>()

async function prepareSeat(code: string, key: string, nickname: string): Promise<void> {
  const known = localStorage.getItem(key)
  if (known) {
    const res = await fetch(`/api/games/${code}/me`, { headers: { 'x-player-token': known }, cache: 'no-store' })
    if (res.ok) return
    if (res.status !== 404) throw new Error('Connexion difficile')
    localStorage.removeItem(key)
  }
  const res = await fetch(`/api/host/games/${code}/test-player`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname }),
  })
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(error ?? 'Impossible de faire entrer cet invité')
  }
  localStorage.setItem(key, ((await res.json()) as { token: string }).token)
}

type SeatState = { status: 'preparing' } | { status: 'ready' } | { status: 'error'; message: string }

/** Un téléphone simulé : prépare l'invité puis affiche sa page joueur. */
function Phone({ code, seat, name, src }: { code: string; seat: number; name: string; src: string }) {
  const [state, setState] = useState<SeatState>({ status: 'preparing' })
  useEffect(() => {
    let alive = true
    ensureSeat(code, seat, name).then(
      () => alive && setState({ status: 'ready' }),
      (e: unknown) => alive && setState({ status: 'error', message: e instanceof Error ? e.message : 'Erreur' }),
    )
    return () => {
      alive = false
    }
  }, [code, seat, name])

  const frame = 'h-[640px] w-[320px] rounded-[2rem] border-[6px] border-black/70 bg-velvet shadow-[0_10px_30px_rgba(0,0,0,0.5)] ring-2 ring-gold/50'
  if (state.status !== 'ready') {
    return (
      <div className={`${frame} flex flex-col items-center justify-center gap-3 p-6 text-center`}>
        <MonkeyHead className="h-16" />
        <p className={state.status === 'error' ? 'text-red-300' : 'text-cream/70'}>
          {state.status === 'error' ? state.message : 'L’invité arrive…'}
        </p>
      </div>
    )
  }
  return <iframe src={src} title={`Téléphone de ${name}`} className={frame} />
}

/**
 * Un téléphone par invité simulé, dans le même navigateur : chaque cadre a son propre jeton
 * (`/jouer/CODE?joueur=N`) et se joue à la souris. Les invités entrent même partie lancée.
 */
export function Simulator({ code, initial }: { code: string; initial: number }) {
  const [count, setCount] = useState(initial)
  const [generation, setGeneration] = useState(0)
  const [reloads, setReloads] = useState<Record<number, number>>({})

  const resize = (next: number) => {
    const n = Math.min(MAX, Math.max(1, next))
    setCount(n)
    window.history.replaceState(null, '', `?n=${n}`)
  }

  const reset = () => {
    if (!window.confirm('Remplacer les invités simulés par de nouveaux ? Les anciens resteront inscrits dans la partie.')) return
    try {
      for (let seat = 1; seat <= MAX; seat++) localStorage.removeItem(seatKey(code, seat))
    } catch {}
    setGeneration((g) => g + 1)
  }

  return (
    <main className="velvet-stage flex min-h-dvh flex-col gap-5 px-5 py-4 text-cream">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <OrganizerMenu />
          <MonkeyHead className="h-10" />
          <div className="flex flex-col">
            <p className="text-[0.65rem] tracking-[0.35em] text-gold-light">SIMULATEUR · SOIRÉE {code}</p>
            <p className="font-elegant text-lg italic text-cream/80">Jouez à la place des invités, un téléphone par cadre.</p>
          </div>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Nombre d’invités">
          <button
            type="button"
            onClick={() => resize(count - 1)}
            disabled={count <= 1}
            aria-label="Un invité de moins"
            className="h-10 w-10 rounded-full border-2 border-gold/70 text-xl font-bold text-gold-light disabled:opacity-40"
          >
            −
          </button>
          <span className="min-w-24 text-center font-display text-lg font-bold tabular-nums">
            {count} invité{count > 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={() => resize(count + 1)}
            disabled={count >= MAX}
            aria-label="Un invité de plus"
            className="h-10 w-10 rounded-full border-2 border-gold/70 text-xl font-bold text-gold-light disabled:opacity-40"
          >
            +
          </button>
        </div>

        <nav className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cream/70">
          <a href={`/ecran/${code}`} target="_blank" rel="noopener" className="underline underline-offset-4">Écran télé ↗</a>
          <a href={`/animer/${code}`} target="_blank" rel="noopener" className="underline underline-offset-4">Télécommande ↗</a>
          <button type="button" onClick={reset} className="underline underline-offset-4">Réinitialiser les invités</button>
          <Link href={`/animer/${code}`} className="rounded-full border border-gold/60 px-4 py-1.5 text-gold-light">← Retour</Link>
        </nav>
      </header>

      <div className="flex flex-wrap justify-center gap-5">
        {Array.from({ length: count }, (_, i) => {
          const seat = i + 1
          const name = GUESTS[i]
          const src = `/jouer/${code}?joueur=${seat}&pseudo=${encodeURIComponent(name)}`
          return (
            <figure key={seat} className="flex flex-col gap-2">
              <figcaption className="flex items-center justify-between gap-2 px-1">
                <span className="font-elegant text-lg italic text-gold-light">{name}</span>
                <span className="flex items-center gap-3 text-xs text-cream/60">
                  <button
                    type="button"
                    onClick={() => setReloads((r) => ({ ...r, [seat]: (r[seat] ?? 0) + 1 }))}
                    className="underline underline-offset-4"
                  >
                    Recharger
                  </button>
                  <a href={src} target="_blank" rel="noopener" className="underline underline-offset-4">Ouvrir ↗</a>
                </span>
              </figcaption>
              <Phone
                key={`${generation}:${reloads[seat] ?? 0}`}
                code={code}
                seat={seat}
                name={name}
                src={src}
              />
            </figure>
          )
        })}
      </div>
    </main>
  )
}
