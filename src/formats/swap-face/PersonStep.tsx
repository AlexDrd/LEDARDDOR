'use client'

import { useEffect, useRef, useState } from 'react'
import { btn, field } from '@/components/AtelierShell'
import { mediaUrl } from '@/client/media'
import { slugFileName, uploadImage, userMessage } from '@/client/image-tools'
import { splitFullName } from '@/lib/person-name'
import type { Person } from './definition'
import { AliasField } from './AliasField'
import { CropBox } from './CropBox'
import { ImageSourcePicker } from './ImageSourcePicker'
import type { PersonCandidate } from '@/server/people'
import { PersonPicker } from './PersonPicker'
import { PhotoSearch, type AutoQuery } from './PhotoSearch'

const join = (p: Person) => `${p.first} ${p.last}`.trim()

/** Une personne : champ unique (suggestions), prénom/nom automatiques, photo (recherche, collage, cadrage, envoi). */
export function PersonStep({ label, person, onPerson, photo, onPhoto, preset }: {
  label: string
  person: Person
  onPerson: (p: Person) => void
  photo: string
  onPhoto: (path: string) => void
  /** Personne choisie hors du champ (duo proposé) : appliquée comme un choix dans les suggestions, à chaque nouveau `key`. */
  preset?: { key: number; candidate: PersonCandidate }
}) {
  const [fullName, setFullName] = useState(join(person))
  const [source, setSource] = useState<{ blob: Blob; key: number; name: string; auto: boolean } | null>(null)
  // Identifiant de la dernière sélection : les résultats d'une sélection périmée sont ignorés.
  const latest = useRef(0)
  // Compteur d'envois distinct de `latest` : `uploading` retombe toujours à false.
  const uploadId = useRef(0)
  const [searchBusy, setSearchBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)
  const [editingParts, setEditingParts] = useState(false)
  const [auto, setAuto] = useState<AutoQuery>({ q: '', key: 0, mainImage: null })

  const name = join(person)
  const showPhoto = photo !== '' && !changing

  function pick(blob: Blob, opts?: { auto?: boolean }) {
    setError(null)
    latest.current += 1
    // Le nom est figé au moment du choix : le fichier correspond à la personne de cet instant.
    setSource({ blob, key: latest.current, name, auto: opts?.auto === true })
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

  function typed(text: string) {
    setFullName(text)
    // Corriger le nom garde les variantes déjà saisies.
    onPerson({ ...splitFullName(text), ...(person.aliases?.length ? { aliases: person.aliases } : {}) })
    // Un cadrage ouvert automatiquement (pas encore validé) est abandonné ; un cadrage manuel reste.
    if (source?.auto) setSource(null)
    // Retaper après un choix annule le flux photo automatique de la personne précédente.
    setAuto((prev) => (prev.q === '' ? prev : { q: '', key: prev.key + 1, mainImage: null }))
  }

  function chosen(c: PersonCandidate) {
    setFullName(c.title)
    // Un cadrage automatique non validé est remplacé : le nouveau choix gagne.
    if (source?.auto) setSource(null)
    onPerson({ first: c.firstName, last: c.lastName })
    // La photo principale ne s'ouvre que s'il n'y a pas encore de photo ; le jeton `key` relance la recherche.
    setAuto((prev) => ({ q: c.title, key: prev.key + 1, mainImage: photo === '' && (!source || source.auto) && !uploading && !linkBusy ? c.image : null }))
  }

  // Duo proposé : même effet qu'un choix dans les suggestions (nom, prénom/nom, photo principale ouverte au cadrage).
  const presetKey = preset?.key ?? 0
  const presetHandled = useRef(presetKey)
  const chosenRef = useRef(chosen)
  const presetRef = useRef(preset)
  useEffect(() => { chosenRef.current = chosen; presetRef.current = preset })
  useEffect(() => {
    if (presetKey === presetHandled.current) return
    presetHandled.current = presetKey
    const c = presetRef.current?.candidate
    if (c) chosenRef.current(c)
  }, [presetKey])

  // Modifier Prénom ou Nom reconstruit le champ en « prénom nom ».
  function setPart(p: Person) {
    onPerson(p)
    setFullName(join(p))
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-bold">{label}</legend>
      <PersonPicker label={label} value={fullName} onText={typed} onChoose={chosen} />
      {editingParts ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <input aria-label={`Prénom de ${label}`} placeholder="Prénom" value={person.first} onChange={(e) => setPart({ ...person, first: e.target.value })} className={field} />
            <input aria-label={`Nom de ${label}`} placeholder="Nom" value={person.last} onChange={(e) => setPart({ ...person, last: e.target.value })} className={field} />
          </div>
          <button type="button" className="w-fit text-sm underline" onClick={() => setEditingParts(false)}>Terminé</button>
        </div>
      ) : (
        <p className="text-sm text-cream/70">
          Prénom : {person.first || '—'} · Nom : {person.last || '—'}{' '}
          <button type="button" className="underline" onClick={() => setEditingParts(true)}>Modifier</button>
        </p>
      )}
      <AliasField label={label} aliases={person.aliases ?? []}
        onChange={(next) => onPerson({ first: person.first, last: person.last, ...(next.length ? { aliases: next } : {}) })} />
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
          <img src={mediaUrl(photo)} alt={`Photo de ${name || label}`} className="size-40 rounded-2xl object-cover object-[50%_15%]" />
          <button type="button" className={btn} onClick={() => setChanging(true)}>Changer la photo</button>
        </div>
      ) : null}
      {/* Toujours monté, masqué pendant le cadrage : la recherche (requête, résultats, pagination) survit à « Annuler ». */}
      <div className={source || uploading || showPhoto ? 'hidden' : 'flex flex-col gap-3'}>
        <PhotoSearch initialQuery={name} autoQuery={auto} onPick={pick} disabled={linkBusy || uploading || (source !== null && !source.auto)} onBusy={setSearchBusy} />
        <ImageSourcePicker label={`Photo de ${name || label}`} onPick={pick} busy={uploading || searchBusy} onBusy={setLinkBusy} />
        {changing ? <button type="button" className={btn} onClick={() => setChanging(false)}>Garder la photo actuelle</button> : null}
      </div>
      {uploading ? <p role="status">Envoi de la photo…</p> : null}
      {error ? <p role="alert" className="rounded-2xl bg-red-500/20 p-3 text-red-200">{error}</p> : null}
    </fieldset>
  )
}
