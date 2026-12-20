'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { requestReplace } from '@/client/generate'
import { uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { normalizeAnswer } from '@/lib/matching'
import { TEAM_COUNTRIES } from '@/lib/pongistes'
import { validateQuestionContent } from '../registry'
import { NameSearch } from '../shared/NameSearch'
import { ItemPhoto } from '../shared/ItemPhoto'
import type { EditorProps } from '../types'
import type { RacisteContent } from './definition'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'
import { FocusPicker } from '../shared/FocusPicker'
import type { PhotoFocus } from '@/lib/photo-focus'

/** Pays de jeu reconnu (nom ou variante, accents et casse ignorés). */
function findTeamCountry(text: string) {
  const q = normalizeAnswer(text)
  if (!q) return null
  return TEAM_COUNTRIES.find((c) => normalizeAnswer(c.name) === q || c.aliases.some((a) => normalizeAnswer(a) === q)) ?? null
}
const lines = (text: string) => [...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))]

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo }: EditorProps<RacisteContent>) {
  const router = useRouter()
  const [name, setName] = useState(initial?.name ?? '')
  const [country, setCountry] = useState(initial?.country ?? '')
  const [aliasText, setAliasText] = useState((initial?.aliases ?? []).join('\n'))
  const [photo, setPhotoRaw] = useState(initial?.photo ?? '')
  const [focus, setFocus] = useState<PhotoFocus | undefined>(initial?.focus)
  // Nouvelle photo : l'ancien cadrage ne vaut plus.
  const setPhoto = (p: string) => { setPhotoRaw(p); setFocus(undefined) }
  const [anecdote, setAnecdote] = useState(initial?.anecdote ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [pointsText, setPointsText] = useState(String(initialPoints))
  const [uploading, setUploading] = useState(false)
  const [searching, setSearching] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const busy = uploading || searching || drawing

  const recognized = findTeamCountry(country)
  const content: RacisteContent = {
    name: name.trim(), photo, ...(focus ? { focus } : {}), country: recognized?.name ?? country.trim(), aliases: lines(aliasText).filter((a) => normalizeAnswer(a) !== normalizeAnswer(recognized?.name ?? country)),
    ...(anecdote.trim() ? { anecdote: anecdote.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  /** Pays reconnu à la validation du champ : nom officiel et variantes acceptées (Angleterre → Royaume-Uni…). */
  function commitCountry(text: string) {
    const c = findTeamCountry(text)
    if (!c) return
    setCountry(c.name)
    setAliasText(c.aliases.join('\n'))
  }

  /**
   * Un pongiste de la base au hasard, absent des questions déjà enregistrées (ou `pick` : celui choisi dans la
   * recherche) ; sa photo est copiée dans le stockage.
   */
  async function draw(pick?: string) {
    setDrawing(true)
    setMessage(null)
    try {
      const item = await requestReplace({ kind: 'raciste', current: name.trim() ? [name.trim()] : [], ...(pick ? { pick } : {}) })
      if (!('country' in item) || !('photo' in item)) throw new Error('Aucun autre pongiste disponible.')
      setName(item.name)
      setCountry(item.country)
      setAliasText(item.aliases.join('\n'))
      setPhoto(item.photo)
      setAnecdote(item.anecdote ?? '')
    } catch (e) {
      setMessage(userMessage(e, 'Aucun autre pongiste disponible.'))
    } finally {
      setDrawing(false)
    }
  }

  async function upload(blob: Blob) {
    setUploading(true)
    setMessage(null)
    try {
      setPhoto(await uploadImage(blob, 'pongiste.jpg'))
    } catch (e) {
      setMessage(userMessage(e, 'Envoi impossible.'))
    } finally {
      setUploading(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const points = Number(pointsText.trim())
    const errs: string[] = []
    if (!content.name) errs.push('Nom : à renseigner.')
    if (!content.country) errs.push('Pays : à renseigner.')
    if (!photo) errs.push('Photo : à ajouter.')
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) errs.push('Points : entier positif ou nul attendu.')
    if (errs.length) return setErrors(errs)
    if (!validateQuestionContent('raciste', content).ok) return setErrors(['Contenu invalide.'])
    setSaving(true)
    setErrors([])
    try {
      const saved = await saveQuestion({ id: questionId, themeId, format: 'raciste', content, points })
      router.push(afterSavePath({ returnTo, themeId, savedId: saved.id, created: !questionId }))
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setSaving(false)
    }
  }

  const h2 = 'text-xl font-bold'
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. Le pongiste</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => void draw()} className="w-fit rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40">
            {drawing ? 'Tirage…' : '↻ Un pongiste au hasard (top 200 et anciens pros)'}
          </button>
          {message ? <p role="alert" className="text-sm text-red-300">{message}</p> : null}
        </div>
        <label className="flex flex-col gap-1">Nom (affiché avec la photo)
          <NameSearch questionId={questionId} value={name} onChange={setName} onPick={(r) => void draw(r.name)} kind="pongiste" className={field}
            busy={drawing} disabled={drawing} placeholder="Tape un nom : pays, photo et anecdote viennent de la base" />
        </label>
        <label className="flex flex-col gap-1">Pays pour lequel il ou elle joue (la réponse)
          <input list="raciste-pays" value={country} onChange={(e) => setCountry(e.target.value)} onBlur={(e) => commitCountry(e.currentTarget.value)}
            className={field} autoComplete="off" />
          <datalist id="raciste-pays">
            {TEAM_COUNTRIES.map((c) => <option key={c.code} value={c.name} />)}
          </datalist>
        </label>
        <p aria-live="polite" className="-mt-3 text-sm text-cream/70">{recognized ? `Reconnu : ${recognized.name}. La nationalité est acceptée aussi.` : 'Tape le pays : ses variantes (Royaume-Uni pour l’Angleterre…) s’ajoutent toutes seules.'}</p>
        <label className="flex flex-col gap-1">Variantes acceptées
          <textarea value={aliasText} onChange={(e) => setAliasText(e.target.value)} className={field} rows={2} placeholder="Une par ligne" />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. La photo</h2>
        {photo ? <FocusPicker src={mediaUrl(photo)} alt={name || 'Pongiste'} focus={focus} onChange={setFocus} /> : null}
        <ItemPhoto name={name.trim()} label={photo ? 'Changer la photo' : 'Photo'} uploading={uploading} onPick={(b) => void upload(b)} onBusy={setSearching} />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Anecdote (affichée avec le pays)
          <textarea value={anecdote} onChange={(e) => setAnecdote(e.target.value)} className={field} rows={2} placeholder="Née à Shanghai (Chine) · n° 16 mondiale" />
        </label>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setPointsText(e.target.value)} className={`${field} w-28`} />
        </label>
        <TestOnScreen format="raciste" content={content} points={pointsText} />
        <Preview content={content} />
        {errors.length > 0 ? (
          <ul role="alert" className="list-disc rounded-2xl bg-red-500/20 p-4 pl-8 text-red-200">
            {errors.map((m) => <li key={m}>{m}</li>)}
          </ul>
        ) : null}
        <button type="submit" disabled={saving || busy} className={btn}>Enregistrer la question</button>
      </section>
    </form>
  )
}
