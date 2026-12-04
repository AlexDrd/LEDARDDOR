'use client'

import { useEffect, useRef, useState } from 'react'
import { ImageSourcePicker } from '../swap-face/ImageSourcePicker'
import { PhotoSearch } from '../swap-face/PhotoSearch'

const small = 'rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40'

/** Image d'un élément : recherche Wikimedia (repliée par défaut) puis collage, fichier ou lien. */
export function ItemPhoto({ name, label, uploading, onPick, onBusy }: {
  name: string
  label: string
  uploading: boolean
  onPick: (blob: Blob) => void
  onBusy: (b: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [searchBusy, setSearchBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const busy = searchBusy || linkBusy
  // Rappel parent lu via une référence : son identité change à chaque rendu du formulaire.
  const onBusyRef = useRef(onBusy)
  useEffect(() => {
    onBusyRef.current = onBusy
  })
  useEffect(() => {
    onBusyRef.current(busy)
  }, [busy])

  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={`${small} w-fit`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? 'Fermer la recherche' : 'Chercher une photo'}
      </button>
      {/* Toujours monté, masqué quand replié : la requête et les résultats survivent à la fermeture. */}
      <div className={open ? 'flex flex-col gap-3' : 'hidden'}>
        <PhotoSearch
          initialQuery={name}
          onPick={(blob) => { setOpen(false); onPick(blob) }}
          disabled={linkBusy || uploading}
          onBusy={setSearchBusy}
        />
      </div>
      <ImageSourcePicker label={label} busy={uploading || searchBusy} onBusy={setLinkBusy} onPick={onPick} />
    </div>
  )
}
