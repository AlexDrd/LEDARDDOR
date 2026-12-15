'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { activeEntry, focusGame, PHASE_LABEL, type MenuEntry, type OpenGame } from '@/client/organizer-menu'
import { shareInvite } from '@/components/InviteButton'

const ENTRIES: { id: Exclude<MenuEntry, 'soiree'>; href: string; label: string }[] = [
  { id: 'nouvelle', href: '/ecran', label: '▶ Nouvelle soirée' },
  { id: 'atelier', href: '/atelier', label: '✎ Atelier' },
  { id: 'compte', href: '/atelier/mot-de-passe', label: '⚙ Mon compte' },
]

const item = 'flex min-h-12 items-center rounded-xl px-4 text-lg active:bg-white/10'
const sub = 'flex min-h-11 items-center rounded-xl px-4 text-base text-cream/85 active:bg-white/10'

/**
 * Menu ☰ de l'organisateur, sur toutes ses pages (jamais côté invités) : Ma soirée (et la soirée ouverte : télécommande,
 * écran télé, inviter), Nouvelle soirée, Atelier, Mon compte. Les soirées ouvertes sont lues à chaque ouverture.
 */
export function OrganizerMenu({ className = '' }: { className?: string }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [games, setGames] = useState<OpenGame[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  // Changement de page (même sans passer par le menu) : le menu se referme.
  const [shownPath, setShownPath] = useState(pathname)
  if (shownPath !== pathname) {
    setShownPath(pathname)
    setOpen(false)
  }
  // Page masquée (gardée montée par <Activity>) : on ne la retrouve jamais avec le menu ouvert.
  useEffect(() => () => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  async function openMenu() {
    setOpen(true)
    setStatus(null)
    setFailed(false)
    try {
      const res = await fetch('/api/host/games', { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { games: { code: string; phase: string }[] }
      setGames(data.games.filter((g): g is OpenGame => g.phase === 'lobby' || g.phase === 'playing'))
    } catch {
      setGames(null)
      setFailed(true)
    }
  }

  const active = activeEntry(pathname)
  const { focus, others } = focusGame(games ?? [], pathname)
  const mark = (on: boolean) => (on ? 'bg-gold/15 font-bold text-gold-light' : '')

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Menu organisateur"
        aria-expanded={open}
        onClick={() => void openMenu()}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/50 text-2xl text-gold-light active:bg-white/10 ${className}`}
      >
        ☰
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu organisateur"
            className="flex h-full w-[min(22rem,88vw)] flex-col gap-2 overflow-y-auto border-r border-gold/40 bg-velvet p-4 text-cream shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="font-display text-lg font-bold tracking-[0.15em] text-gold-light">LE DARD D&apos;OR</p>
              <button ref={closeBtn} type="button" aria-label="Fermer le menu" onClick={close} className="h-11 w-11 rounded-xl text-2xl active:bg-white/10">
                ✕
              </button>
            </div>

            <nav className="flex flex-col gap-1" aria-label="Organisateur">
              <Link href="/animer" onClick={() => setOpen(false)} className={`${item} ${mark(active === 'soiree' && pathname === '/animer')}`}>
                🎬 Ma soirée
              </Link>
              {focus ? (
                <div className="ml-3 flex flex-col gap-1 border-l-2 border-gold/30 pl-2">
                  <p className="px-4 pt-1 text-sm tracking-[0.2em] text-gold-light">
                    {focus.code} · {PHASE_LABEL[focus.phase]}
                  </p>
                  <Link href={`/animer/${focus.code}`} onClick={() => setOpen(false)}
                    className={`${sub} ${mark(pathname === `/animer/${focus.code}`)}`}>
                    Télécommande
                  </Link>
                  <a href={`/ecran/${focus.code}`} target="_blank" rel="noopener" className={sub}>Écran télé ↗</a>
                  <button type="button" onClick={() => { setStatus(null); void shareInvite(focus.code).then(setStatus) }} className={`${sub} text-left`}>
                    Inviter 📤
                  </button>
                  {status ? <p role="status" className="break-all px-4 text-sm text-cream/75">{status}</p> : null}
                  {others.map((g) => (
                    <Link key={g.code} href={`/animer/${g.code}`} onClick={() => setOpen(false)} className={`${sub} text-cream/70`}>
                      Autre soirée : {g.code} · {PHASE_LABEL[g.phase]}
                    </Link>
                  ))}
                </div>
              ) : failed ? (
                <p className="ml-3 px-4 text-sm text-cream/60">Soirées indisponibles</p>
              ) : games && games.length === 0 ? (
                <p className="ml-3 px-4 text-sm text-cream/60">Aucune soirée en cours</p>
              ) : null}

              {ENTRIES.map((e) => (
                <Link key={e.id} href={e.href} onClick={() => setOpen(false)} className={`${item} ${mark(active === e.id)}`}>
                  {e.label}
                </Link>
              ))}
            </nav>
          </div>
          <button type="button" aria-label="Fermer le menu" tabIndex={-1} onClick={close} className="flex-1 bg-black/50" />
        </div>
      ) : null}
    </>
  )
}
