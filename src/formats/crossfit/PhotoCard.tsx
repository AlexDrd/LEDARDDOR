'use client'

import { useEffect, useRef, useState } from 'react'
import { ToolError, uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { field } from '@/components/AtelierShell'
import { ItemPhoto } from '../shared/ItemPhoto'
import { cutArea } from './crop'
import { CropPicker } from './CropPicker'
import { CHOICES, type Choice, type CropArea, type CrossfitPhoto, type Quality } from './definition'

/** Cadre proposé sur une nouvelle photo : au milieu, prêt à être déplacé. */
const FIRST_CROP: CropArea = { x: 30, y: 25, w: 40, h: 40 }
/** Le zoom n'est envoyé qu'une fois le cadre posé : pas un fichier par petit réglage. */
const SETTLE_MS = 900
const QUALITIES: { id: Quality | undefined; label: string }[] = [
  { id: undefined, label: 'Originale' }, { id: 'moyenne', label: 'Un peu dégradée' }, { id: 'basse', label: 'Très dégradée' },
]
/** Les fichiers en ligne, et les réglages dont ils viennent. */
interface Cut { crop: CropArea; zoom: string; ratio: number; quality?: Quality }

/** Ce que la carte donne au formulaire : la photo prête, ou ce qui lui manque. */
export interface CardState { value: CrossfitPhoto | null; missing: string | null; busy: boolean }

/** Une photo de la question : son cadre, sa réponse et sa chute. */
export function PhotoCard({ title, initial, onState, actions }: {
  title: string
  initial?: CrossfitPhoto
  onState: (state: CardState) => void
  actions?: React.ReactNode
}) {
  const [photo, setPhoto] = useState(initial?.photo ?? '')
  // Cadre affiché ; `cut` le rattrape une fois le zoom envoyé.
  const [crop, setCrop] = useState<CropArea | null>(initial?.crop ?? null)
  const [quality, setQuality] = useState<Quality | undefined>(initial?.quality)
  const [cut, setCut] = useState<Cut | null>(initial ? {
    crop: initial.crop, zoom: initial.zoom, ratio: initial.ratio, ...(initial.quality ? { quality: initial.quality } : {}),
  } : null)
  const [answer, setAnswer] = useState<Choice | null>(initial?.answer ?? null)
  const [caption, setCaption] = useState(initial?.caption ?? '')
  const [uploading, setUploading] = useState(false)
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  // Le fichier d'origine, plus net que la copie en ligne ; absent quand on rouvre une question.
  const source = useRef<Blob | null>(null)
  // Un seul réglage compte : le dernier.
  const latest = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const settling = crop !== null && (cut?.crop !== crop || cut.quality !== quality)
  const busy = uploading || searching || settling

  // Rappel parent lu via une référence : son identité change à chaque rendu du formulaire.
  const onStateRef = useRef(onState)
  useEffect(() => { onStateRef.current = onState })
  useEffect(() => {
    const missing = !photo ? 'photo à ajouter' : !cut ? 'cadre à placer' : !answer ? 'CrossFit ou gang bang ?' : null
    onStateRef.current({
      busy, missing,
      value: photo && cut && answer ? { photo, ...cut, answer, ...(caption.trim() ? { caption: caption.trim() } : {}) } : null,
    })
  }, [photo, cut, answer, caption, busy])

  async function pickPhoto(blob: Blob) {
    setUploading(true)
    setMessage(null)
    try {
      const path = await uploadImage(blob, 'photo.jpg')
      source.current = blob
      setPhoto(path)
      setCut(null)
      setQuality(undefined)
      settle({ ...FIRST_CROP }, undefined)
    } catch (e) {
      setMessage(userMessage(e, 'Envoi impossible.'))
    } finally {
      setUploading(false)
    }
  }
  function settle(nextCrop: CropArea, nextQuality: Quality | undefined) {
    const n = ++latest.current
    if (timer.current) clearTimeout(timer.current)
    setCrop(nextCrop)
    setQuality(nextQuality)
    setMessage(null)
    timer.current = setTimeout(() => void bake(nextCrop, nextQuality, n), SETTLE_MS)
  }
  async function bake(nextCrop: CropArea, nextQuality: Quality | undefined, n: number) {
    try {
      if (!source.current) {
        const res = await fetch(mediaUrl(photo))
        if (!res.ok) throw new ToolError('Photo introuvable : choisis-la de nouveau.')
        source.current = await res.blob()
      }
      const made = await cutArea(source.current, nextCrop, nextQuality)
      const zoom = await uploadImage(made.zoom, 'zoom.jpg', { resize: false })
      if (n === latest.current) setCut({ crop: nextCrop, zoom, ratio: made.ratio, ...(nextQuality ? { quality: nextQuality } : {}) })
    } catch (e) {
      if (n !== latest.current) return
      setMessage(userMessage(e, 'Recadrage impossible.'))
      setCrop(cut?.crop ?? null)
      setQuality(cut?.quality)
    }
  }

  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-3xl border border-gold/30 bg-black/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-gold-light">{title}</h3>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {photo ? <CropPicker src={mediaUrl(photo)} crop={crop} baked={cut && !settling ? mediaUrl(cut.zoom) : undefined} onChange={(c) => settle(c, quality)} /> : null}
      {photo && crop ? (
        <div role="group" aria-label={`Qualité du zoom, ${title}`} className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-cream/80">Qualité du zoom</span>
          {QUALITIES.map((q) => (
            <button key={q.label} type="button" aria-pressed={quality === q.id} onClick={() => { if (quality !== q.id) settle(crop, q.id) }}
              className={`min-h-10 rounded-xl border-2 bg-white/10 px-3 text-sm ${quality === q.id ? 'border-gold text-gold' : 'border-transparent'}`}>
              {q.label}
            </button>
          ))}
          <span className="text-sm text-cream/60">La réponse montre toujours la photo d&apos;origine.</span>
        </div>
      ) : null}
      <p role="status" className="min-h-5 text-sm text-gold-light">{uploading ? 'Envoi…' : settling ? 'Réglage en cours d’enregistrement…' : ''}</p>
      {message ? <p role="alert" className="text-sm text-red-300">{message}</p> : null}
      <ItemPhoto name="crossfit" label={photo ? 'Changer la photo' : 'Photo'} uploading={uploading} onPick={(b) => void pickPhoto(b)} onBusy={setSearching} />
      <div role="group" aria-label={`Réponse, ${title}`} className="flex flex-wrap gap-3">
        {(['A', 'B'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={answer === c} onClick={() => setAnswer(c)}
            className={`rounded-2xl border-4 bg-white/10 px-6 py-3 text-xl font-bold ${answer === c ? 'border-gold text-gold' : 'border-transparent'}`}>
            {CHOICES[c]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">La chute (affichée avec la réponse, facultative)
        <input value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} className={field} placeholder="Vous avez l’esprit mal placé" />
      </label>
    </section>
  )
}
