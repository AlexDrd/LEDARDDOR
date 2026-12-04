'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlayerAnswerProps } from '../types'
import { Countdown, useRemaining } from '@/components/Countdown'
import { mediaUrl } from '@/client/media'
import { displayedOrder, moveItem, nextSend, orderSettled, type PendingOrder } from './order-state'

const GOLD = '#B8864B'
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

  function move(index: number, delta: -1 | 1) {
    const next = moveItem(order, index, delta)
    setLocal(next)
    setDirty(true)
    if (debounce.current) clearTimeout(debounce.current)
    // Dernier instant : pas de délai, pour ne pas perdre le déplacement.
    if (left !== null && left <= BUZZER_SECONDS) enqueue(next.join(','))
    else debounce.current = setTimeout(() => enqueue(next.join(',')), DEBOUNCE_MS)
  }

  const sending = dirty || (pending !== null && !pending.expired)
  const btn = 'h-14 w-14 shrink-0 rounded-xl bg-[#2a3d4a] text-2xl font-bold text-white disabled:opacity-30'
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="sticky top-0 z-10 flex w-full justify-center bg-[#1F2F3A] py-2">
        <Countdown remaining={left} className="text-3xl font-bold tabular-nums text-[#B8864B]" />
      </div>
      <p className="text-center text-base font-semibold text-[#B8864B]">Classement de ton équipe</p>
      <ol className="flex w-full flex-col gap-2">
        {order.map((id, index) => {
          const item = byId.get(id)
          return (
            <li key={id} className="flex min-w-0 items-center gap-3 rounded-2xl border-2 bg-[#2a3d4a] p-2" style={{ borderColor: sending ? GOLD : 'transparent' }}>
              <span className="w-7 shrink-0 text-center text-xl font-bold text-[#B8864B]">{index + 1}</span>
              {item?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(item.image)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              ) : null}
              <span className="min-w-0 flex-1 break-words text-lg font-bold leading-tight text-white">{item?.name}</span>
              <button type="button" aria-label={`Monter ${item?.name ?? ''}`} disabled={closed || index === 0} onClick={() => move(index, -1)} className={btn}>▲</button>
              <button type="button" aria-label={`Descendre ${item?.name ?? ''}`} disabled={closed || index === order.length - 1} onClick={() => move(index, 1)} className={btn}>▼</button>
            </li>
          )
        })}
      </ol>
      <p role="status" className="min-h-7 text-center text-lg font-semibold text-[#B8864B]">{error}</p>
    </div>
  )
}
