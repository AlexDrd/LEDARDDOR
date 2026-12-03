'use client'

import { useRef, useState } from 'react'
import { mediaUrl, resizeImage } from '@/client/media'

async function upload(file: File): Promise<string> {
  const blob = await resizeImage(file)
  const form = new FormData()
  form.set('file', blob, file.name)
  const res = await fetch('/api/host/media', { method: 'POST', body: form })
  const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
  if (!res.ok || !body.path) throw new Error(body.error ?? 'Envoi impossible.')
  return body.path
}

/** Zone de dépôt (glisser-déposer, fichier ou appareil photo) ; l'image est redimensionnée puis envoyée. */
export function ImageDrop({ label, path, onChange }: { label: string; path: string; onChange: (path: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)

  async function handle(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      onChange(await upload(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); void handle(e.dataTransfer.files[0]) }}
      className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-white/30 p-3 text-center"
    >
      <p className="font-bold">{label}</p>
      {path ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(path)} alt={label} className="h-28 w-28 rounded-xl object-cover" />
      ) : (
        <p className="py-8 text-sm text-white/60">Déposez une image ici</p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} className="rounded-xl bg-white/15 px-3 py-2 text-sm">Choisir</button>
        <button type="button" onClick={() => camRef.current?.click()} className="rounded-xl bg-white/15 px-3 py-2 text-sm">Appareil photo</button>
        {path ? <button type="button" onClick={() => onChange('')} className="rounded-xl bg-red-500/30 px-3 py-2 text-sm">Retirer</button> : null}
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { void handle(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void handle(e.target.files?.[0]); e.target.value = '' }} />
      {busy ? <p role="status" className="text-sm">Envoi…</p> : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
