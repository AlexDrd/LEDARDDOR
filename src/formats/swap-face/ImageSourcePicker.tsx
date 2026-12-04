'use client'

import { useEffect, useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { importImageUrl, pickImageFile, userMessage, ToolError } from '@/client/image-tools'

const NOT_IMAGE = "Ce n'est pas une image."

/** Zone de sélection d'une image : collage, glisser-déposer, fichier, appareil photo ou lien. */
export function ImageSourcePicker({ label, onPick, busy, onBusy }: { label: string; onPick: (blob: Blob) => void; busy?: boolean; onBusy?: (b: boolean) => void }) {
  const [link, setLink] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const disabled = busy || loading
  // Après démontage, un import qui se termine ne doit plus appeler onPick.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => { onBusy?.(loading) }, [loading, onBusy])

  async function importLink(url: string) {
    const clean = url.trim()
    if (!clean || disabled) return
    setLoading(true)
    setError(null)
    try {
      const blob = await importImageUrl(clean)
      if (!mounted.current) return
      if (blob.type && !blob.type.startsWith('image/')) throw new ToolError(NOT_IMAGE)
      setLink('')
      onPick(blob)
    } catch (e) {
      if (mounted.current) setError(userMessage(e, 'Import impossible.'))
    } finally {
      if (mounted.current) setLoading(false)
    }
  }

  function handleFile(file: File | null | undefined) {
    if (!file || disabled) return
    setError(null)
    if (!file.type.startsWith('image/')) {
      setError(NOT_IMAGE)
      return
    }
    onPick(file)
  }

  function handleTransfer(dt: DataTransfer, textTypes: string[]) {
    if (disabled) return
    const file = pickImageFile(dt)
    if (file) {
      handleFile(file)
      return
    }
    const text = textTypes.map((t) => dt.getData(t)).find((v) => v)?.trim() ?? ''
    if (text.startsWith('http') || text.startsWith('data:image/')) void importLink(text)
    else setError(NOT_IMAGE)
  }

  function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return
    e.preventDefault()
    handleTransfer(e.clipboardData, ['text/plain'])
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    handleTransfer(e.dataTransfer, ['text/uri-list', 'text/plain'])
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
