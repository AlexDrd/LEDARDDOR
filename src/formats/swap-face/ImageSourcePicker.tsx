'use client'

import { useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { fetchViaServer, pickImageFile } from '@/client/image-tools'

/** Zone de sélection d'une image : collage, glisser-déposer, fichier, appareil photo ou lien. */
export function ImageSourcePicker({ label, onPick, busy }: { label: string; onPick: (blob: Blob) => void; busy?: boolean }) {
  const [link, setLink] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const disabled = busy || loading

  async function importLink(url: string) {
    const clean = url.trim()
    if (!clean) return
    setLoading(true)
    setError(null)
    try {
      const blob = await fetchViaServer(clean)
      if (blob.type && !blob.type.startsWith('image/')) throw new Error('Ce n\'est pas une image.')
      setLink('')
      onPick(blob)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import impossible.')
    } finally {
      setLoading(false)
    }
  }

  function handleFile(file: File | null | undefined) {
    if (!file) return
    setError(null)
    if (!file.type.startsWith('image/')) {
      setError('Ce n\'est pas une image.')
      return
    }
    onPick(file)
  }

  function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return
    const file = pickImageFile(e.clipboardData)
    if (file) {
      e.preventDefault()
      handleFile(file)
      return
    }
    const text = e.clipboardData.getData('text/plain').trim()
    e.preventDefault()
    if (text.startsWith('http')) void importLink(text)
    else setError('Ce n\'est pas une image.')
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    const file = pickImageFile(e.dataTransfer)
    if (file) {
      handleFile(file)
      return
    }
    const text = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')).trim()
    if (text.startsWith('http')) void importLink(text)
    else setError('Ce n\'est pas une image.')
  }

  return (
    <div
      tabIndex={0}
      onPaste={onPaste}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-white/30 p-3 text-center focus:border-[#B8864B] focus:outline-none"
    >
      <p className="font-bold">{label}</p>
      <p className="text-sm text-white/60">Clique ici puis Ctrl+V, glisse une image, ou importe un lien</p>
      <div className="flex gap-2">
        <button type="button" disabled={disabled} onClick={() => fileRef.current?.click()} className="rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-50">Choisir</button>
        <button type="button" disabled={disabled} onClick={() => camRef.current?.click()} className="rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-50">Appareil photo</button>
      </div>
      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        <input
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void importLink(link) } }}
          placeholder="Coller un lien d'image"
          aria-label="Coller un lien d'image"
          className={`${field} min-w-0 flex-1 !py-2 !text-base`}
        />
        <button type="button" disabled={disabled || !link.trim()} onClick={() => void importLink(link)} className={btn}>Importer</button>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = '' }} />
      {disabled ? <p role="status" className="text-sm">Chargement…</p> : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </div>
  )
}
