'use client'

import { useState } from 'react'
import { btn } from '@/components/AtelierShell'
import { mediaUrl } from '@/client/media'
import { downloadFromMedia, slugFileName, uploadImage, userMessage } from '@/client/image-tools'
import type { Person } from './definition'
import { ImageSourcePicker } from './ImageSourcePicker'

const REMAKER_URL = 'https://remaker.ai/face-swap-free/'
const name = (p: Person) => `${p.first} ${p.last}`.trim()

function Block({ title, face, body, faceName, bodyName, faceOrig, bodyOrig, result, fileName, onResult }: {
  title: string
  face: string
  body: string
  faceName: string
  bodyName: string
  faceOrig: string
  bodyOrig: string
  result: string
  fileName: string
  onResult: (path: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = faceOrig !== '' && bodyOrig !== ''

  async function download(path: string, who: string) {
    setError(null)
    try { await downloadFromMedia(path, slugFileName(who)) }
    catch { setError('Téléchargement impossible, réessayez.') }
  }

  async function upload(blob: Blob) {
    setBusy(true)
    setError(null)
    try { onResult(await uploadImage(blob, fileName)) }
    catch (e) { setError(userMessage(e, 'Envoi impossible, réessayez.')) }
    finally { setBusy(false) }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/10 p-4">
      <h3 className="font-bold">{title}</h3>
      <p>Dans Remaker : <em>Original Image</em> = photo de {body}, <em>Target face</em> = photo de {face}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={!ready} onClick={() => download(bodyOrig, bodyName)}>Télécharger la photo de {body}</button>
        <button type="button" className={btn} disabled={!ready} onClick={() => download(faceOrig, faceName)}>Télécharger la photo de {face}</button>
        <a href={REMAKER_URL} target="_blank" rel="noopener noreferrer" className={btn}>Ouvrir Remaker ↗</a>
      </div>
      {!ready ? <p className="text-sm opacity-80">Choisis d&apos;abord les deux photos</p> : null}
      {result ? (
        <div className="flex flex-col items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaUrl(result)} alt={title} className="size-40 rounded-2xl object-cover object-[50%_15%]" />
          <button type="button" className={btn} onClick={() => onResult('')}>Retirer</button>
        </div>
      ) : (
        <ImageSourcePicker label={`Résultat : ${title}`} onPick={upload} busy={busy} />
      )}
      {error ? <p role="alert" className="rounded-2xl bg-red-500/20 p-3 text-red-200">{error}</p> : null}
    </section>
  )
}

/** Étape Remaker : télécharger les deux photos, faire l'échange, déposer le résultat. */
export function RemakerStep({ a, b, origA, origB, swap1, swap2, onSwap1, onSwap2 }: {
  a: Person
  b: Person
  origA: string
  origB: string
  swap1: string
  swap2: string
  onSwap1: (path: string) => void
  onSwap2: (path: string) => void
}) {
  const A = name(a) || 'A'
  const B = name(b) || 'B'
  return (
    <div className="flex flex-col gap-4">
      <Block title={`Visage de ${A} sur le corps de ${B}`} face={A} body={B} faceName={A} bodyName={B}
        faceOrig={origA} bodyOrig={origB} result={swap1} fileName="swap-1.jpg" onResult={onSwap1} />
      <Block title={`Visage de ${B} sur le corps de ${A} (facultatif)`} face={B} body={A} faceName={B} bodyName={A}
        faceOrig={origB} bodyOrig={origA} result={swap2} fileName="swap-2.jpg" onResult={onSwap2} />
    </div>
  )
}
