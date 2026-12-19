'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Invitation, JoinForm, Welcome, shell } from '@/app/jouer/[code]/play'
import { FinderIcon } from '@/components/AvatarIcon'

const bar = 'min-h-11 rounded-full border border-gold/50 px-4 py-1 text-sm font-bold text-gold-light active:bg-white/10'

export function JoinTrial() {
  const [joined, setJoined] = useState<{ nickname: string; avatar: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [taken, setTaken] = useState<string[]>([])

  // « Comme s'il y avait du monde » : un emoji sur trois est déjà pris.
  useEffect(() => {
    if (!busy) return
    let alive = true
    fetch('/api/avatars', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((all: string[]) => { if (alive) setTaken(all.filter((_, i) => i % 3 === 0)) })
      .catch(() => {})
    return () => { alive = false }
  }, [busy])

  return (
    <main className={shell}>
      <div className="flex w-full max-w-sm flex-col items-center gap-2 rounded-2xl bg-black/40 px-4 py-3 text-center">
        <p className="text-sm text-cream/80">Essai : rien n’est envoyé ni enregistré.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/atelier" className={`${bar} inline-flex items-center`}>← Atelier</Link>
          {joined ? (
            <button type="button" className={bar} onClick={() => setJoined(null)}>↺ Recommencer</button>
          ) : (
            <button type="button" aria-pressed={busy} className={`${bar} ${busy ? 'bg-gold/30' : ''}`} onClick={() => setBusy((b) => !b)}>
              {busy ? '✓ Emojis déjà pris' : 'Emojis déjà pris'}
            </button>
          )}
        </div>
      </div>
      {joined ? (
        <>
          <Welcome {...joined} />
          <section className="flex w-full max-w-sm flex-col items-center gap-2 rounded-2xl border border-gold/40 bg-black/30 p-4">
            <p className="text-sm tracking-[0.2em] text-gold-light">SUR LA TÉLÉ, QUAND TU TROUVES</p>
            <p className="flex items-center gap-3 font-display text-3xl font-black"><FinderIcon player={joined} size="5rem" /> {joined.nickname}</p>
          </section>
        </>
      ) : (
        <>
          <Invitation code="ESSAI" light={false} />
          <JoinForm code="" storeKey="" taken={busy ? taken : []} autoJoin={false} onDone={() => {}} onTrial={(nickname, avatar) => setJoined({ nickname, avatar })} />
        </>
      )}
    </main>
  )
}
