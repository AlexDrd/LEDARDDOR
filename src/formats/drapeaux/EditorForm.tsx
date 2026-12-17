'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { saveQuestion } from '@/app/atelier/actions'
import { afterSavePath } from '@/client/quiz-draft'
import { requestReplace } from '@/client/generate'
import { fetchViaServer, uploadImage, userMessage } from '@/client/image-tools'
import { mediaUrl } from '@/client/media'
import { btn, field } from '@/components/AtelierShell'
import { COUNTRIES, findCountry, flagSourceUrl, suggestCountries } from '@/lib/countries'
import { flagPoints } from '@/lib/flag-levels'
import { ImageSourcePicker } from '../swap-face/ImageSourcePicker'
import { validateQuestionContent } from '../registry'
import type { EditorProps } from '../types'
import {
  contentAliases, initialCountryState, officialCountry, resolveCountry, type CountryInputState,
} from './country-input'
import type { DrapeauxContent } from './definition'
import { Preview } from './Preview'
import { TestOnScreen } from '../shared/TestOnScreen'

const FIELD_LABELS: [string, string][] = [
  ['country', 'Pays'], ['flagImage', 'Drapeau'], ['aliases', 'Variantes acceptées'],
]
/** Messages zod (chemin : message) -> phrases françaises, dédoublonnées. */
const frenchErrors = (errs: string[]) => [...new Set(errs.map((e) => {
  const label = FIELD_LABELS.find(([k]) => e.startsWith(k))?.[1]
  return label ? `${label} : à renseigner.` : 'Contenu invalide.'
}))]

export function EditorForm({ themeId, questionId, initial, initialPoints = 1, returnTo }: EditorProps<DrapeauxContent>) {
  const router = useRouter()
  const [query, setQuery] = useState(initial?.country ?? '')
  const [cs, setCs] = useState(() => initialCountryState(initial))
  const [anecdote, setAnecdote] = useState(initial?.anecdote ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  // Nouvelle question : les points suivent le pays (2 pour un drapeau très difficile) tant qu'on ne les change pas.
  const [ownPoints, setOwnPoints] = useState<string | null>(questionId ? String(initialPoints) : null)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<{ message: string; retry: string | null } | null>(null)
  const [pickerBusy, setPickerBusy] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [drawError, setDrawError] = useState<string | null>(null)
  // Copie synchrone de `cs` : lue par les minuteries et les imports asynchrones (jamais d'état périmé).
  const csRef = useRef(cs)
  // Jeton anti-périmé partagé par l'import automatique et la zone d'image : le dernier lancé gagne.
  const importToken = useRef(0)
  const pendingKind = useRef<'auto' | 'pick' | null>(null)
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(pause.current), [])

  const recognized = findCountry(query)
  const country = officialCountry(query)
  const pointsText = ownPoints ?? String(flagPoints(cs.countryCode))
  const content: DrapeauxContent = {
    countryCode: cs.countryCode, country, aliases: contentAliases(cs.aliasText, country), flagImage: cs.flagImage,
    ...(anecdote.trim() ? { anecdote: anecdote.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
  }

  function update(next: CountryInputState) {
    csRef.current = next
    setCs(next)
  }

  function runFlagTask(kind: 'auto' | 'pick', task: () => Promise<string>, failure: string, retry: string | null) {
    const token = ++importToken.current
    pendingKind.current = kind
    setImporting(true)
    setImportError(null)
    void (async () => {
      try {
        const path = await task()
        if (token !== importToken.current) return
        update({ ...csRef.current, flagImage: path, flagAuto: kind === 'auto' })
      } catch (e) {
        if (token !== importToken.current) return
        setImportError({ message: userMessage(e, failure), retry })
      } finally {
        if (token === importToken.current) {
          pendingKind.current = null
          setImporting(false)
        }
      }
    })()
  }

  function importFlag(code: string) {
    runFlagTask('auto', async () => uploadImage(await fetchViaServer(flagSourceUrl(code)), `${code}.png`), 'Import du drapeau impossible.', code)
  }

  /** Reconnaissance du pays : après une pause de frappe, ou à la validation (`commit` : nom officiel). */
  function applyCountry(text: string, commit: boolean) {
    clearTimeout(pause.current)
    const r = resolveCountry(csRef.current, text, { commit })
    if (r.state !== csRef.current) update(r.state)
    if (r.text !== text) setQuery(r.text)
    if (r.cancelImport) {
      // Un drapeau personnalisé en cours d'envoi n'est pas abandonné.
      if (pendingKind.current === 'auto') {
        importToken.current++
        pendingKind.current = null
        setImporting(false)
      }
      setImportError((e) => (e?.retry ? null : e))
    }
    if (r.importCode) importFlag(r.importCode)
  }

  function onCountryChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value
    setQuery(value)
    clearTimeout(pause.current)
    // Choix dans la liste (pas une frappe) : appliqué tout de suite.
    const inputType = (e.nativeEvent as InputEvent).inputType
    const picked = (!inputType || inputType === 'insertReplacementText') && COUNTRIES.some((c) => c.name === value)
    if (picked) return applyCountry(value, true)
    pause.current = setTimeout(() => applyCountry(value, false), 500)
  }

  /** « Changer » : un autre pays au hasard, absent des questions déjà enregistrées ; son drapeau s'importe tout seul. */
  async function drawCountry() {
    setDrawing(true)
    setDrawError(null)
    try {
      const item = await requestReplace({ kind: 'drapeau', current: csRef.current.countryCode ? [csRef.current.countryCode] : [] })
      if (!('countryCode' in item)) throw new Error('Aucun autre pays disponible.')
      setQuery(item.country)
      applyCountry(item.country, true)
    } catch (e) {
      setDrawError(userMessage(e, 'Aucun autre pays disponible.'))
    } finally {
      setDrawing(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const points = Number(pointsText.trim())
    if (pointsText.trim() === '' || !Number.isInteger(points) || points < 0) return setErrors(['Points : entier positif ou nul attendu.'])
    // Reconnaissance pas encore appliquée (pause en cours) : l'appliquer d'abord.
    if (resolveCountry(csRef.current, query, { commit: true }).state !== csRef.current) return applyCountry(query, true)
    const v = validateQuestionContent('drapeaux', content)
    if (!v.ok) return setErrors(frenchErrors(v.errors))
    setBusy(true)
    setErrors([])
    try {
      const saved = await saveQuestion({ id: questionId, themeId, format: 'drapeaux', content, points })
      router.push(afterSavePath({ returnTo, themeId, savedId: saved.id, created: !questionId }))
    } catch {
      setErrors(['Enregistrement impossible, réessayez.'])
      setBusy(false)
    }
  }

  const h2 = 'text-xl font-bold'
  return (
    <form onSubmit={submit} className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className={h2}>1. Le pays</h2>
        <label className="flex flex-col gap-1">Pays
          <input list="drapeaux-pays" value={query} onChange={onCountryChange} className={field} autoComplete="off"
            onBlur={(e) => applyCountry(e.currentTarget.value, true)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              applyCountry(e.currentTarget.value, true)
            }} />
          <datalist id="drapeaux-pays">
            {suggestCountries(query).map((c) => <option key={c.code} value={c.name} />)}
          </datalist>
        </label>
        <p aria-live="polite" className="-mt-3 min-h-6 text-sm text-cream/70">{recognized ? `Reconnu : ${recognized.name}` : 'Tape le nom d’un pays : son drapeau s’importe tout seul.'}</p>
        <div className="-mt-2 flex flex-wrap items-center gap-3">
          <button type="button" disabled={drawing || importing} onClick={() => void drawCountry()}
            className="w-fit rounded-xl bg-white/15 px-3 py-2 text-sm disabled:opacity-40">
            {drawing ? 'Tirage…' : '↻ Changer : un autre pays au hasard'}
          </button>
          {drawError ? <p role="alert" className="text-sm text-red-300">{drawError}</p> : null}
        </div>
        <label className="flex flex-col gap-1">Variantes acceptées
          <textarea value={cs.aliasText} onChange={(e) => update({ ...csRef.current, aliasText: e.target.value })} className={field} rows={3} placeholder="Une par ligne" />
        </label>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>2. Le drapeau</h2>
        {importing ? <p role="status">Import du drapeau…</p> : null}
        {importError ? (
          <div role="alert" className="flex flex-wrap items-center gap-4 rounded-2xl bg-red-500/20 p-4 text-red-200">
            <p>{importError.message}</p>
            {importError.retry ? (
              <button type="button" className={btn} onClick={() => importFlag(importError.retry!)}>Réessayer</button>
            ) : null}
          </div>
        ) : null}
        {cs.flagImage ? (
          <div className="w-fit rounded-2xl bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(cs.flagImage)} alt="Drapeau" className="h-32 w-auto object-contain" />
          </div>
        ) : null}
        <ImageSourcePicker label="Ou colle ton propre drapeau" busy={importing || pickerBusy} onBusy={setPickerBusy}
          onPick={(blob) => runFlagTask('pick', () => uploadImage(blob, 'drapeau.png'), 'Envoi impossible.', null)} />
      </section>
      <section className="flex flex-col gap-4">
        <h2 className={h2}>3. Vérifier et enregistrer</h2>
        <label className="flex flex-col gap-1">Anecdote (affichée à la fin)
          <textarea value={anecdote} onChange={(e) => setAnecdote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Note pour l&apos;animateur
          <textarea value={note} onChange={(e) => setNote(e.target.value)} className={field} rows={2} />
        </label>
        <label className="flex flex-col gap-1">Points
          <input type="number" min={0} value={pointsText} onChange={(e) => setOwnPoints(e.target.value)} className={`${field} w-28`} />
          <span className="text-xs text-cream/60">
            1 point par drapeau, 2 pour les très difficiles (Afrique hors Méditerranée, Moyen-Orient, petites îles).
          </span>
        </label>
        <TestOnScreen format="drapeaux" content={content} points={pointsText} />
        <Preview content={content} />
        {errors.length > 0 ? (
          <ul role="alert" className="list-disc rounded-2xl bg-red-500/20 p-4 pl-8 text-red-200">
            {errors.map((m) => <li key={m}>{m}</li>)}
          </ul>
        ) : null}
        <button type="submit" disabled={busy || importing} className={btn}>Enregistrer la question</button>
      </section>
    </form>
  )
}
