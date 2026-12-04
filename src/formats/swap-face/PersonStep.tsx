'use client'

import { useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { mediaUrl } from '@/client/media'
import { slugFileName, uploadImage } from '@/client/image-tools'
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
  const [source, setSource] = useState<{ blob: Blob; key: number } | null>(null)
  const [counter, setCounter] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)

  const name = join(person)
  const showPhoto = photo !== '' && !changing

  function pick(blob: Blob) {
    setError(null)
    setCounter((c) => c + 1)
    setSource({ blob, key: counter + 1 })
  }

  async function cropped(blob: Blob) {
    setSource(null)
    setUploading(true)
    setError(null)
    try {
      onPhoto(await uploadImage(blob, slugFileName(name)))
      setChanging(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi impossible, réessayez.')
    } finally {
      setUploading(false)
    }
  }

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
        <CropBox key={source.key} source={source.blob} onDone={cropped} onCancel={() => setSource(null)} />
      ) : showPhoto ? (
        <div className="flex flex-col items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(photo)} alt={`Photo de ${name || label}`} className="size-40 rounded-2xl object-cover" />
          <button type="button" className={btn} onClick={() => setChanging(true)}>Changer la photo</button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <PhotoSearch initialQuery={name} onPick={pick} />
          <ImageSourcePicker label={`Photo de ${name || label}`} onPick={pick} busy={uploading} />
          {changing ? <button type="button" className={btn} onClick={() => setChanging(false)}>Garder la photo actuelle</button> : null}
        </div>
      )}
      {uploading ? <p>Envoi de la photo…</p> : null}
      {error ? <p role="alert" className="rounded-2xl bg-red-500/20 p-3 text-red-200">{error}</p> : null}
    </fieldset>
  )
}
