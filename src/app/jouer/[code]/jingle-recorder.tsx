'use client'

import { useEffect, useRef, useState } from 'react'
import { jingleUrl, levelBuffer, playBuffer, playJingle } from '@/client/ambiance'
import { unlockAudio } from '@/client/audio'
import { channelsOf, decodeSound, useRecorder } from '@/client/use-recorder'
import { MAX_JINGLE_SECONDS, type TeamJingle } from '@/lib/jingle'
import { cutMono, encodeWav, soundBounds } from '@/lib/wav'

const soft = 'flex min-h-12 flex-1 items-center justify-center rounded-full border-2 border-gold/60 px-4 text-base font-bold text-gold-light disabled:opacity-40 active:scale-95'
const message = (e: unknown) => (e instanceof Error ? e.message : 'Enregistrement impossible, réessaie.')

/** Cri d'équipe : enregistré par l'un des joueurs, réécouté, puis envoyé ; la télé le joue quand l'équipe trouve. */
export function JingleRecorder({ code, token, jingle }: { code: string; token: string; jingle?: TeamJingle }) {
  const [draft, setDraft] = useState<{ sound: AudioBuffer; wav: ArrayBuffer } | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const silence = useRef<(() => void) | null>(null)
  /** Arrête le son en cours. Un téléphone qui refuse (son déjà fini) ne doit jamais bloquer l'action demandée. */
  function hush() {
    try {
      silence.current?.()
    } catch {}
    silence.current = null
  }
  useEffect(() => hush, [])

  const { recording, opening, record, stop } = useRecorder({
    voice: true,
    maxSeconds: MAX_JINGLE_SECONDS,
    onError: setNote,
    onSound: (blob) => void keep(blob),
  })

  async function keep(blob: Blob) {
    setBusy(true)
    try {
      const raw = await decodeSound(blob)
      const channels = channelsOf(raw)
      if (!channels.some((c) => c.some((v) => Math.abs(v) > 0.02))) throw new Error('On n’entend rien : rapproche le téléphone et criez plus fort !')
      const { start, end } = soundBounds(channels, raw.sampleRate)
      const wav = encodeWav(cutMono(channels, raw.sampleRate, start, Math.min(end, start + MAX_JINGLE_SECONDS)), raw.sampleRate)
      setDraft({ wav, sound: levelBuffer(await decodeSound(new Blob([wav], { type: 'audio/wav' }))) })
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }

  function start() {
    hush()
    setDraft(null)
    setNote(null)
    void record()
  }

  function listen() {
    hush()
    const ctx = unlockAudio()
    if (draft && ctx) {
      const src = playBuffer(ctx, draft.sound)
      silence.current = () => src.stop()
    } else if (jingle) {
      silence.current = playJingle(jingleUrl(jingle)).stop
    }
  }

  async function send() {
    if (!draft) return
    hush()
    setBusy(true)
    setNote(null)
    try {
      const form = new FormData()
      form.set('token', token)
      form.set('file', new File([draft.wav], 'cri.wav', { type: 'audio/wav' }))
      const res = await fetch(`/api/games/${code}/jingle`, { method: 'POST', body: form })
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Envoi impossible, réessaie.')
      setDraft(null)
      setNote('C’est dans la boîte !')
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Cri d'équipe" className="flex w-full max-w-sm flex-col gap-3 rounded-3xl border border-gold/40 bg-black/25 p-5 text-center">
      <p className="text-xl font-bold text-gold-light">📣 Votre cri d&apos;équipe</p>
      <p className="text-base text-cream/80">
        {recording
          ? 'Criez tous ensemble !'
          : draft
            ? 'Ça vous va ?'
            : jingle
              ? `Enregistré par ${jingle.by}. La télé le joue quand vous trouvez.`
              : `Un slogan, un cri de guerre… ${MAX_JINGLE_SECONDS} secondes au plus. La télé le joue quand vous trouvez. Un seul téléphone suffit.`}
      </p>
      {recording ? (
        <button type="button" onClick={stop} className="relative min-h-16 overflow-hidden rounded-full bg-red-700 px-6 text-xl font-bold text-cream">
          <span aria-hidden className="cry-gauge absolute inset-0 bg-red-500" style={{ animationDuration: `${MAX_JINGLE_SECONDS}s` }} />
          <span className="relative">■ Terminé</span>
        </button>
      ) : draft ? (
        <>
          <button type="button" disabled={busy} onClick={() => void send()} className="gold-button min-h-14 rounded-full px-6 text-lg font-bold uppercase tracking-[0.08em] disabled:opacity-50">✓ Garder ce cri</button>
          <div className="flex gap-2">
            <button type="button" className={soft} onClick={listen}>▶ Écouter</button>
            <button type="button" className={soft} disabled={busy} onClick={start}>↺ Refaire</button>
          </div>
        </>
      ) : (
        <>
          <button type="button" disabled={busy || opening} onClick={start} className={jingle ? soft : 'gold-button min-h-14 rounded-full px-6 text-lg font-bold uppercase tracking-[0.08em] disabled:opacity-50'}>
            🎙 {opening ? 'Ouverture du micro…' : jingle ? 'Le refaire' : 'Enregistrer'}
          </button>
          {jingle ? <button type="button" className={soft} onClick={listen}>▶ Écouter</button> : null}
        </>
      )}
      {jingle?.muted ? <p className="text-sm text-cream/60">🔇 L&apos;animateur l&apos;a coupé pour l&apos;instant.</p> : null}
      {note ? <p role="status" className="text-sm text-gold-light">{note}</p> : null}
    </section>
  )
}
