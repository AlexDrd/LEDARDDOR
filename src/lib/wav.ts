/** Extrait mono, remis à plein volume : `channels` (un tableau par voie), bornes en secondes. */
export function cutMono(channels: Float32Array[], rate: number, start: number, end: number): Float32Array {
  const total = channels[0]?.length ?? 0
  const from = Math.max(0, Math.min(total, Math.round(start * rate)))
  const to = Math.max(from, Math.min(total, Math.round(end * rate)))
  const out = new Float32Array(to - from)
  let peak = 0
  for (let i = 0; i < out.length; i++) {
    let v = 0
    for (const c of channels) v += c[from + i]
    out[i] = v / channels.length
    peak = Math.max(peak, Math.abs(out[i]))
  }
  // Son quasi muet : on ne gonfle pas le souffle.
  const gain = peak > 0.01 ? 0.95 / peak : 1
  const fade = Math.min(Math.round(rate * 0.01), Math.floor(out.length / 2))
  for (let i = 0; i < out.length; i++) {
    // Bords adoucis (10 ms) : pas de « clac » à la coupe.
    const edge = fade > 0 ? Math.min(1, i / fade, (out.length - 1 - i) / fade) : 1
    out[i] *= gain * edge
  }
  return out
}

/** Début et fin du son utile (secondes), blancs retirés. */
export function soundBounds(channels: Float32Array[], rate: number): { start: number; end: number } {
  const total = channels[0]?.length ?? 0
  let peak = 0
  for (const c of channels) for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(c[i]))
  const floor = peak * 0.04
  const loud = (i: number) => channels.some((c) => Math.abs(c[i]) > floor)
  let a = 0
  let b = total - 1
  while (a < total && !loud(a)) a++
  while (b > a && !loud(b)) b--
  if (a >= total) return { start: 0, end: total / rate }
  return { start: Math.max(0, a / rate - 0.03), end: Math.min(total / rate, b / rate + 0.1) }
}

/** Fichier WAV 16 bits mono : lu par tous les navigateurs, quel que soit le format d'origine. */
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true)
  return buf
}
