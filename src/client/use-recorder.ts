import { useCallback, useEffect, useRef, useState } from 'react'
import { unlockAudio } from './audio'

/** Décode un son (ou la piste son d'une vidéo) ; l'erreur est déjà en français. */
export async function decodeSound(blob: Blob): Promise<AudioBuffer> {
  const ctx = unlockAudio()
  if (!ctx) throw new Error('Ce navigateur ne sait pas lire les sons.')
  return ctx.decodeAudioData(await blob.arrayBuffer()).catch(() => {
    throw new Error('Son illisible : essaie un MP3 ou un M4A, ou enregistre au micro.')
  })
}

/** Au-delà, le micro ne s'ouvrira plus (demande d'autorisation restée sans réponse, micro gardé par le téléphone) : on le dit au lieu d'attendre sans fin. */
const MIC_TIMEOUT_MS = 15_000

export const channelsOf = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i))

/**
 * Enregistrement au micro. `voice` : traitement de la voix du téléphone (sinon brut : un extrait joué par un
 * autre appareil serait étouffé). `maxSeconds` : arrêt automatique.
 */
export function useRecorder({ voice = false, maxSeconds, onSound, onError }: {
  voice?: boolean
  maxSeconds?: number
  onSound: (sound: Blob) => void
  onError: (message: string) => void
}): { recording: boolean; opening: boolean; record: () => Promise<void>; stop: () => void } {
  const [recording, setRecording] = useState(false)
  /** Entre l'appui et l'ouverture du micro : plusieurs secondes sur certains téléphones. */
  const [opening, setOpening] = useState(false)
  const asking = useRef(false)
  const recorder = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const callbacks = useRef({ onSound, onError })
  useEffect(() => { callbacks.current = { onSound, onError } })

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  // Page quittée : micro coupé.
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stop()
    }
  }, [stop])

  async function record() {
    if (asking.current) return
    asking.current = true
    setOpening(true)
    unlockAudio()
    let stream: MediaStream
    let timer: ReturnType<typeof setTimeout> | undefined
    let late = false
    try {
      const asked = navigator.mediaDevices.getUserMedia({ audio: voice ? true : { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      // Ouvert après coup : refermé aussitôt, plus personne ne l'attend.
      void asked.then((s) => { if (late) for (const t of s.getTracks()) t.stop() }, () => {})
      stream = await Promise.race([asked, new Promise<never>((_, reject) => { timer = setTimeout(() => { late = true; reject(new Error('late')) }, MIC_TIMEOUT_MS) })])
    } catch {
      callbacks.current.onError(late ? 'Le micro ne répond pas : recharge la page, puis réessaie.' : 'Micro indisponible : autorise-le pour ce site, puis réessaie.')
      return
    } finally {
      clearTimeout(timer)
      asking.current = false
      setOpening(false)
    }
    const release = () => { for (const t of stream.getTracks()) t.stop() }
    if (!alive.current) return release()
    try {
      const r = new MediaRecorder(stream)
      const parts: Blob[] = []
      const timer = maxSeconds ? setTimeout(() => { if (r.state === 'recording') r.stop() }, maxSeconds * 1000) : undefined
      r.ondataavailable = (e) => { if (e.data.size > 0) parts.push(e.data) }
      r.onstop = () => {
        clearTimeout(timer)
        release()
        if (!alive.current) return
        setRecording(false)
        callbacks.current.onSound(new Blob(parts, { type: r.mimeType }))
      }
      recorder.current = r
      r.start()
      setRecording(true)
    } catch {
      release()
      callbacks.current.onError('Ce navigateur ne sait pas enregistrer.')
    }
  }

  return { recording, opening, record, stop }
}
