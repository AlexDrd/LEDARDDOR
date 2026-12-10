'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { GenerateBar, RESERVABLE } from '@/formats/GenerateBar'
import type { FormatId } from '@/formats/types'
import { field } from './AtelierShell'

/**
 * Page d'un thème : « Remplir la réserve », plusieurs questions inédites créées et enregistrées d'un coup.
 * `formats` : les jeux proposés (un seul dans un thème réservé).
 */
export function ReservePanel({ themeId, formats }: { themeId: string; formats: { id: FormatId; label: string }[] }) {
  const router = useRouter()
  const offered = formats.filter((f) => RESERVABLE.includes(f.id))
  const [format, setFormat] = useState<FormatId | undefined>(offered[0]?.id)
  const [message, setMessage] = useState<string | null>(null)
  if (!format) return null
  const s = (n: number) => (n > 1 ? 's' : '')
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4" aria-label="Remplir la réserve">
      <p className="text-sm tracking-[0.3em] text-gold-light">✨ REMPLIR LA RÉSERVE</p>
      {offered.length > 1 ? (
        <label className="flex flex-col gap-1">Jeu
          <select value={format} onChange={(e) => { setFormat(e.target.value as FormatId); setMessage(null) }} className={field}>
            {offered.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
      ) : null}
      <GenerateBar
        key={format}
        format={format}
        reserve={{
          themeId,
          onDone: ({ created, stopped }) => {
            setMessage(`${created} question${s(created)} créée${s(created)}.${stopped ? ` Arrêt avant la fin : ${stopped}` : ''}`)
            router.refresh()
          },
        }}
      />
      {message ? <p role="status" className="font-semibold text-gold-light">{message}</p> : null}
    </section>
  )
}
