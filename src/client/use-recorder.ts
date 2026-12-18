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
}): { recording: boolean; record: () => Promise<void>; stop: () => void } {
  const [recording, setRecording] = useState(false)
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
    unlockAudio()
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: voice ? true : { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    } catch {
      callbacks.current.onError('Micro indisponible : autorise-le pour ce site, puis réessaie.')
      return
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

  return { recording, record, stop }
}
