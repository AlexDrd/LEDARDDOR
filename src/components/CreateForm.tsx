'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { btn, field } from './AtelierShell'

/** Champ + bouton de création (thème ou quiz) ; redirige vers la page créée. */
export function CreateForm({ label, action, hrefPrefix }: {
  label: string
  action: (name: string) => Promise<{ id: string }>
  hrefPrefix: string
}) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      const { id } = await action(name)
      router.push(`${hrefPrefix}/${id}`)
    } catch {
      setError('Création impossible, réessayez.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label} className={`${field} flex-1`} />
        <button type="submit" disabled={busy || !name.trim()} className={btn}>Créer</button>
      </div>
      {error ? <p role="alert" className="text-red-300">{error}</p> : null}
    </form>
  )
}
