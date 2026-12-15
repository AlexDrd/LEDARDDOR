'use client'

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'
import { mediaUrl } from '@/client/media'
import { displayedOrder, dropIndex, moveItem, moveTo, nextSend, orderSettled, type PendingOrder } from './order-state'

const GOLD = '#C9A24B'
/** Envoi après ce délai sans nouveau déplacement. */
const DEBOUNCE_MS = 400
/** Délai de secours : sans nouvel instantané, l'état « envoi en cours » retombe quand même (l'ordre envoyé reste affiché). */
const PENDING_FALLBACK_MS = 2000
/** En fin de manche (secondes restantes <= ce seuil), on envoie sans attendre. */
const BUZZER_SECONDS = 2

interface Item { id: string; name: string; image: string }
/** `expired` : délai de secours écoulé ; l'ordre envoyé reste affiché jusqu'au prochain instantané, sans bordure « envoi ». */
type Pending = PendingOrder & { id: number; expired?: boolean }

export function PlayerAnswer({ view, round, myTeamAnswer, onAnswer }: PlayerAnswerProps) {
  const data = view.data as { items?: Item[] }
  const items = data.items ?? []
  const ids = items.map((i) => i.id)
  const byId = new Map(items.map((i) => [i.id, i]))
  const left = useRemaining(round?.team?.deadline ?? null)
  const closed = round?.status !== 'open' || left === 0

  // Ordre local : déplacements non envoyés (dirty) ou en vol (pending). Sinon, l'instantané reprend la main.
  const [local, setLocal] = useState<string[] | null>(null)
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [error, setError] = useState<string | null>(null)

  const latestAnswer = useRef(myTeamAnswer)
  // Réponse d'équipe fiable pour éviter un envoi inutile : seulement quand aucun envoi n'attend sa confirmation.
  const confirmed = useRef<string | null>(null)
  useEffect(() => {
    latestAnswer.current = myTeamAnswer
    confirmed.current = pending ? null : myTeamAnswer
  }, [myTeamAnswer, pending])
  const seq = useRef(0)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null)
  // File d'envoi : un seul envoi en vol, le plus récent ordre est gardé en attente.
  const inFlight = useRef(false)
  const queued = useRef<string | null>(null)
  const lastSent = useRef<string | null>(null)
  const unmounted = useRef(false)
  useEffect(() => {
    unmounted.current = false
    return () => {
      unmounted.current = true
      if (debounce.current) clearTimeout(debounce.current)
      if (fallback.current) clearTimeout(fallback.current)
    }
  }, [])

  // Ajustements pendant le rendu (pas d'effet).
  if (pending && orderSettled(pending, myTeamAnswer)) setPending(null)
  if (local && !dirty && !pending) setLocal(null)

  const order = displayedOrder(ids, myTeamAnswer, local)

  // Animation de glissement (FLIP) : chaque ligne part de son ancienne place et glisse vers la nouvelle.
  const rows = useRef(new Map<string, HTMLLIElement>())
  const tops = useRef(new Map<string, number>())
  const orderKey = order.join(',')
  useLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const next = new Map<string, number>()
    rows.current.forEach((el, id) => {
      const top = el.offsetTop
      next.set(id, top)
      const prev = tops.current.get(id)
      if (!reduced && prev !== undefined && prev !== top) {
        el.animate([{ transform: `translateY(${prev - top}px)` }, { transform: 'translateY(0)' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' })
      }
    })
    tops.current = next
  }, [orderKey])

  async function pump() {
    const text = nextSend(inFlight.current, queued.current, lastSent.current, confirmed.current)
    if (text === null || unmounted.current) {
      if (!inFlight.current) queued.current = null
      if (!inFlight.current && debounce.current === null) setDirty(false)
      return
    }
    const id = ++seq.current
    queued.current = null
    inFlight.current = true
    lastSent.current = text
    if (fallback.current) clearTimeout(fallback.current)
    setDirty(debounce.current !== null)
    setError(null)
    setPending({ id, text, resolved: false, base: null })
    try {
      await onAnswer(text)
      setPending((p) => (p?.id === id ? { ...p, resolved: true, base: latestAnswer.current } : p))
      fallback.current = setTimeout(() => setPending((p) => (p?.id === id ? { ...p, expired: true } : p)), PENDING_FALLBACK_MS)
    } catch (e) {
      lastSent.current = null
      setPending((p) => (p?.id === id ? null : p))
      setError(e instanceof Error && e.message ? e.message : 'Envoi impossible, réessaie.')
    } finally {
      inFlight.current = false
    }
    void pump()
  }

  function enqueue(text: string) {
    debounce.current = null
    queued.current = text
    void pump()
  }

  function schedule(next: string[]) {
    if (debounce.current) clearTimeout(debounce.current)
    // Dernier instant : pas de délai, pour ne pas perdre le déplacement.
    if (left !== null && left <= BUZZER_SECONDS) enqueue(next.join(','))
    else debounce.current = setTimeout(() => enqueue(next.join(',')), DEBOUNCE_MS)
  }

  function move(index: number, delta: -1 | 1) {
    const next = moveItem(order, index, delta)
    setLocal(next)
    setDirty(true)
    schedule(next)
  }

  // Glisser-déposer par la poignée : l'ordre suit le doigt, l'envoi part au lâcher.
  const list = useRef<HTMLOListElement>(null)
  const [dragId, setDragId] = useState<string | null>(null)

  function grab(e: PointerEvent<HTMLElement>, id: string) {
    if (closed) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragId(id)
    setDirty(true)
    // Pas d'envoi pendant le geste.
    if (debounce.current) { clearTimeout(debounce.current); debounce.current = null }
  }

  function drag(e: PointerEvent<HTMLElement>) {
    if (dragId === null || closed || !list.current) return
    const from = order.indexOf(dragId)
    if (from < 0) return
    // Positions de mise en page (offsetTop), insensibles aux glissements animés en cours.
    const top = list.current.getBoundingClientRect().top
    const centers = order.map((id) => {
      const el = rows.current.get(id)
      return el ? el.offsetTop + el.offsetHeight / 2 : 0
    })
    const to = dropIndex(centers, from, e.clientY - top)
    if (to !== from) setLocal(moveTo(order, from, to))
  }

  function drop() {
    if (dragId === null) return
    setDragId(null)
    // Toujours planifier : un ordre déjà envoyé ou confirmé n'est pas renvoyé (nextSend), et un déplacement
    // aux flèches dont l'envoi attendait (annulé à la prise) repart bien.
    schedule(order)
  }

  const sending = dirty || (pending !== null && !pending.expired)
  // Lignes compactes : micro-photo, petites flèches, le nom garde la place même sur un téléphone étroit.
  const btn = 'flex h-8 w-8 items-center justify-center rounded-md bg-black/30 text-sm font-bold text-cream ring-1 ring-gold/40 disabled:opacity-25'
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="sticky top-0 z-10 flex w-full justify-center bg-velvet py-2">
        <Countdown remaining={left} className="text-3xl font-bold tabular-nums text-gold" />
      </div>
      <p className="text-center text-base font-semibold text-gold">Classement de ton équipe</p>
      {closed ? null : <p className="-mt-2 text-center text-xs text-cream/60">Fais glisser par la poignée ⠿ ou utilise les flèches</p>}
      <ol ref={list} className="relative flex w-full select-none flex-col gap-1.5">
        {order.map((id, index) => {
          const item = byId.get(id)
          const held = dragId === id
          return (
            <li
              key={id}
              ref={(el) => { if (el) rows.current.set(id, el); else rows.current.delete(id) }}
              className={`flex min-w-0 items-center gap-2 rounded-xl border-2 bg-bordeaux py-1 pl-1 pr-1 transition-shadow ${held ? 'relative z-10 shadow-[0_8px_24px_rgba(0,0,0,0.6)] ring-2 ring-gold-light' : ''}`}
              style={{ borderColor: sending ? GOLD : 'transparent' }}
            >
              {/* Poignée : seule zone qui bloque le défilement de la page, pour que la liste reste défilable ailleurs. */}
              <span
                aria-hidden
                onPointerDown={(e) => grab(e, id)}
                onPointerMove={drag}
                onPointerUp={drop}
                onPointerCancel={drop}
                className={`flex shrink-0 touch-none items-center gap-1 self-stretch rounded-lg pl-1 pr-0.5 ${closed ? '' : held ? 'cursor-grabbing bg-black/30' : 'cursor-grab'}`}
              >
                {closed ? null : <span className="text-lg leading-none text-cream/50">⠿</span>}
                <span className="w-5 text-center text-lg font-bold text-gold">{index + 1}</span>
                {item?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mediaUrl(item.image)} alt="" draggable={false} className="h-8 w-8 rounded object-cover object-[50%_15%]" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 break-words text-[15px] font-bold leading-tight text-cream">{item?.name}</span>
              <span className="flex shrink-0 gap-1">
                <button type="button" aria-label={`Monter ${item?.name ?? ''}`} disabled={closed || index === 0} onClick={() => move(index, -1)} className={btn}>▲</button>
                <button type="button" aria-label={`Descendre ${item?.name ?? ''}`} disabled={closed || index === order.length - 1} onClick={() => move(index, 1)} className={btn}>▼</button>
              </span>
            </li>
          )
        })}
      </ol>
      <p role="status" className="min-h-7 text-center text-lg font-semibold text-gold">{error}</p>
    </div>
  )
}
