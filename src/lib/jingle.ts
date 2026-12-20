/** Cri d'équipe : un son court enregistré avec le téléphone d'un joueur, joué sur la télé quand l'équipe trouve. */
export interface TeamJingle {
  /** Nom du fichier (équipe qui l'a enregistré : il suit l'équipe dans les parties suivantes). */
  file: string
  at: number
  /** Pseudo de celui qui l'a enregistré. */
  by: string
  /** Coupé par l'animateur. */
  muted?: boolean
  /** Volume réglé par l'animateur, en % (absent : 100). */
  volume?: number
}

export const MAX_JINGLE_SECONDS = 5
/** 5 s de WAV 16 bits mono à 48 kHz, avec de la marge. */
export const MAX_JINGLE_BYTES = 700_000

export const jinglePath = (file: string) => `jingles/${file}`

/** Un vrai fichier WAV d'une durée raisonnable (l'envoi vient du téléphone d'un joueur : rien n'est tenu pour acquis). */
export function isJingleWav(buf: ArrayBuffer): boolean {
  if (buf.byteLength <= 44 || buf.byteLength > MAX_JINGLE_BYTES) return false
  const v = new DataView(buf)
  const text = (at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3))
  if (text(0) !== 'RIFF' || text(8) !== 'WAVE' || text(12) !== 'fmt ') return false
  const bytesPerSecond = v.getUint32(28, true)
  return bytesPerSecond > 0 && (buf.byteLength - 44) / bytesPerSecond <= MAX_JINGLE_SECONDS + 0.5
}
