'use client'

import { useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { mediaUrl } from '@/client/media'
import { slugFileName, uploadImage, userMessage } from '@/client/image-tools'
import { splitFullName } from '@/lib/person-name'
import type { Person } from './definition'
import { CropBox } from './CropBox'
import { ImageSourcePicker } from './ImageSourcePicker'
import { PhotoSearch } from './PhotoSearch'

const join = (p: Person) => `${p.first} ${p.last}`.trim()

/** Une personne : nom complet, prénom/nom, photo (recherche, collage, cadrage, envoi). */
export function PersonStep({ label, person, onPerson, photo, onPhoto }: {
  label: string
  person: Person
  onPerson: (p: Person) => void
  photo: string
  onPhoto: (path: string) => void
}) {
  const [fullName, setFullName] = useState(join(person))
  const [source, setSource] = useState<{ blob: Blob; key: number; name: string } | null>(null)
  // Identifiant de la dernière sélection : les résultats d'une sélection périmée sont ignorés.
  const latest = useRef(0)
  // Compteur d'envois distinct de `latest` : `uploading` retombe toujours à false.
  const uploadId = useRef(0)
  const [searchBusy, setSearchBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)

  const name = join(person)
  const showPhoto = photo !== '' && !changing

  function pick(blob: Blob) {
    setError(null)
    latest.current += 1
    // Le nom est figé au moment du choix : le fichier correspond à la personne de cet instant.
    setSource({ blob, key: latest.current, name })
  }

  async function cropped(blob: Blob, id: number, fileOwner: string) {
    setSource(null)
    const upload = ++uploadId.current
    setUploading(true)
    setError(null)
    try {
      // Le cadrage sort déjà un JPEG réduit : pas de seconde compression.
      const path = await uploadImage(blob, slugFileName(fileOwner), { resize: false })
      if (latest.current !== id) return
      onPhoto(path)
      setChanging(false)
    } catch (e) {
      if (latest.current !== id) return
      setError(userMessage(e, 'Envoi impossible, réessayez.'))
    } finally {
      if (uploadId.current === upload) setUploading(false)
    }
  }

  // Règle : « Nom complet » reste tel que l'utilisateur l'a tapé (espaces compris) et est
  // redécoupé à chaque frappe ; modifier Prénom ou Nom le reconstruit en « prénom nom » (trim).
  function setPart(p: Person) {
    onPerson(p)
    setFullName(join(p))
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-bold">{label}</legend>
      <label className="flex flex-col gap-1">Nom complet
        <input value={fullName} onChange={(e) => { setFullName(e.target.value); onPerson(splitFullName(e.target.value)) }} className={field} placeholder="Ex. Mimie Mathy" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <input aria-label={`Prénom de ${label}`} placeholder="Prénom" value={person.first} onChange={(e) => setPart({ ...person, first: e.target.value })} className={field} />
        <input aria-label={`Nom de ${label}`} placeholder="Nom" value={person.last} onChange={(e) => setPart({ ...person, last: e.target.value })} className={field} />
      </div>
      {source ? (
        <>
          <p className="font-semibold">3. Cadrage</p>
          <CropBox key={source.key} source={source.blob} onDone={(c) => cropped(c, source.key, source.name)} onCancel={() => setSource(null)} />
        </>
      ) : (
        <p className="font-semibold">2. Photo</p>
      )}
      {!source && showPhoto ? (
        <div className="flex flex-col items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(photo)} alt={`Photo de ${name || label}`} className="size-40 rounded-2xl object-cover" />
          <button type="button" className={btn} onClick={() => setChanging(true)}>Changer la photo</button>
        </div>
      ) : null}
      {/* Toujours monté, masqué pendant le cadrage : la recherche (requête, résultats, pagination) survit à « Annuler ». */}
      <div className={source || uploading || showPhoto ? 'hidden' : 'flex flex-col gap-3'}>
        <PhotoSearch initialQuery={name} onPick={pick} disabled={linkBusy || uploading} onBusy={setSearchBusy} />
        <ImageSourcePicker label={`Photo de ${name || label}`} onPick={pick} busy={uploading || searchBusy} onBusy={setLinkBusy} />
        {changing ? <button type="button" className={btn} onClick={() => setChanging(false)}>Garder la photo actuelle</button> : null}
      </div>
      {uploading ? <p role="status">Envoi de la photo…</p> : null}
      {error ? <p role="alert" className="rounded-2xl bg-red-500/20 p-3 text-red-200">{error}</p> : null}
    </fieldset>
  )
}
