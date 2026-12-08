'use client'

import { useState } from 'react'
import type { HostSnapshot } from '@/engine/snapshot'

export type GoToCommand = { type: 'goTo'; index: number; end?: number; fresh?: boolean }
type Group = HostSnapshot['outline'][number]

/** Le jeu qui contient l'élément `index`. */
export function groupOf(outline: Group[], index: number): Group | undefined {
  return outline.find((g) => index >= g.start && index <= g.end)
}

/**
 * Télécommande : sommaire de la partie pour revenir sur un jeu (ou une question précise), au besoin à neuf,
 * et « Revenir à jour » pour repartir du début du dernier jeu atteint.
 */
export function OutlinePanel({ snapshot, busy, run }: {
  snapshot: Pick<HostSnapshot, 'phase' | 'outline' | 'furthest' | 'position'>
  busy: string | null
  run: (key: string, cmd: GoToCommand) => Promise<boolean>
}) {
  const [fresh, setFresh] = useState(false)
  if (snapshot.phase !== 'playing' || snapshot.outline.length === 0) return null
  const here = snapshot.position - 1
  const current = groupOf(snapshot.outline, here)
  const latest = groupOf(snapshot.outline, snapshot.furthest)
  const behind = !!latest && latest !== current && here < latest.start
  const off = busy === 'goTo'

  const go = (title: string, index: number, end: number) => {
    if (fresh && !window.confirm(`Rejouer « ${title} » à neuf ? Ses jugements et propositions sont effacés. Les points déjà donnés restent : corrige-les à la main au besoin.`)) return
    navigator.vibrate?.(15)
    void run('goTo', { type: 'goTo', index, end, ...(fresh ? { fresh: true } : {}) })
  }

  return (
    <>
      {behind && latest ? (
        <button
          type="button"
          disabled={off}
          onClick={() => void run('goTo', { type: 'goTo', index: latest.start })}
          className="gold-button flex min-h-14 flex-col items-center justify-center rounded-2xl px-3 text-lg font-bold disabled:opacity-50 active:brightness-90"
        >
          ⏩ Revenir à jour
          <span className="max-w-full truncate text-xs font-semibold opacity-80">Début de « {latest.title} »</span>
        </button>
      ) : null}
      <details className="rounded-2xl border border-gold/30 bg-black/25 p-4">
        <summary className="cursor-pointer text-sm tracking-[0.3em] text-gold-light">📚 SOMMAIRE DE LA PARTIE</summary>
        <label className="mt-3 flex items-center gap-2 text-sm text-cream/80">
          <input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} className="h-5 w-5 accent-[#C9A24B]" />
          Rejouer à neuf (efface les jugements du duel, les propositions et les votes déjà comptés)
        </label>
        <ol className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
          {snapshot.outline.map((g) => {
            const isCurrent = g === current
            const done = !isCurrent && g.start <= snapshot.furthest
            return (
              <li key={g.start} className={`rounded-xl px-3 py-2 ${isCurrent ? 'bg-gold/15 ring-1 ring-gold/60' : 'bg-black/20'}`}>
                <div className="flex items-center gap-2">
                  <span aria-hidden className="w-5 shrink-0 text-center">{isCurrent ? '▶' : done ? '✓' : '·'}</span>
                  <span className={`min-w-0 flex-1 truncate font-bold ${done || isCurrent ? '' : 'text-cream/60'}`}>{g.title}</span>
                  <button
                    type="button"
                    disabled={off}
                    onClick={() => go(g.title, g.start, g.end)}
                    className="shrink-0 rounded-full border border-gold/60 px-3 py-1 text-sm font-bold text-gold-light disabled:opacity-40"
                  >
                    Aller
                  </button>
                </div>
                {g.items.length > 1 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 pl-7">
                    {g.items.map((it, k) => (
                      <button
                        key={it.index}
                        type="button"
                        disabled={off}
                        title={it.label}
                        onClick={() => go(`${g.title} · ${it.label}`, it.index, it.index)}
                        className={`min-h-9 min-w-9 rounded-lg px-2 text-sm font-bold disabled:opacity-40 ${it.index === here ? 'bg-gold text-velvet' : it.index <= snapshot.furthest ? 'bg-white/15' : 'bg-white/5 text-cream/60'}`}
                      >
                        {k + 1}
                      </button>
                    ))}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      </details>
    </>
  )
}
