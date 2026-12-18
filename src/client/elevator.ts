/** Musique d'ascenseur d'origine : une petite bossa écrite pour l'occasion (8 mesures, jouée en boucle). */
const BEAT = 60 / 116
const BEATS = 32
export const ELEVATOR_SECONDS = BEAT * BEATS

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Un accord par mesure : basse (fondamentale, quinte) et notes plaquées. */
const BARS: { bass: [number, number]; chord: number[] }[] = [
  { bass: [36, 43], chord: [64, 67, 71] }, // Do maj7
  { bass: [33, 40], chord: [60, 64, 67] }, // La m7
  { bass: [38, 45], chord: [65, 69, 72] }, // Ré m7
  { bass: [31, 38], chord: [65, 69, 71] }, // Sol 9
  { bass: [40, 47], chord: [62, 67, 71] }, // Mi m7
  { bass: [33, 40], chord: [61, 64, 67] }, // La 7
  { bass: [38, 45], chord: [65, 69, 72] }, // Ré m7
  { bass: [31, 38], chord: [65, 69, 71] }, // Sol 9
]
/** Mélodie : [temps, durée en temps, note]. */
const TUNE: [number, number, number][] = [
  [0, 1.5, 79], [1.5, 0.5, 76], [2, 1.5, 71], [4, 1, 72], [5, 0.5, 76], [5.5, 2, 79],
  [8, 1.5, 81], [9.5, 0.5, 77], [10, 1.5, 74], [12, 1, 77], [13, 0.5, 74], [13.5, 2, 71],
  [16, 1.5, 79], [17.5, 0.5, 83], [18, 1.5, 79], [20, 1, 76], [21, 0.5, 73], [21.5, 2, 69],
  [24, 1, 77], [25, 0.5, 76], [25.5, 1, 74], [27, 1, 72], [28, 1.5, 71], [29.5, 0.5, 74], [30, 1.2, 71],
]

function note(ctx: BaseAudioContext, type: OscillatorType, midi: number, at: number, length: number, volume: number) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = hz(midi)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(volume, at + 0.012)
  g.gain.exponentialRampToValueAtTime(volume * 0.3, at + length * 0.7)
  g.gain.linearRampToValueAtTime(0, at + length)
  o.connect(g).connect(ctx.destination)
  o.start(at)
  o.stop(at + length)
}

function shaker(ctx: BaseAudioContext, hiss: AudioBuffer, at: number, volume: number) {
  const src = ctx.createBufferSource()
  src.buffer = hiss
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 7000
  const g = ctx.createGain()
  g.gain.setValueAtTime(volume, at)
  g.gain.exponentialRampToValueAtTime(0.0005, at + 0.05)
  src.connect(high).connect(g).connect(ctx.destination)
  src.start(at, 0, 0.06)
}

export function renderElevator(rate: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.round(ELEVATOR_SECONDS * rate), rate)
  const hiss = ctx.createBuffer(1, Math.round(rate * 0.1), rate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  BARS.forEach(({ bass, chord }, bar) => {
    const t = bar * 4
    for (const [beat, n] of [[0, bass[0]], [1.5, bass[0]], [2, bass[1]], [3.5, bass[1]]]) note(ctx, 'triangle', n + 12, (t + beat) * BEAT, BEAT * 0.48, 0.3)
    for (const beat of [0, 1, 2.5, 3.5]) for (const n of chord) note(ctx, 'sine', n, (t + beat) * BEAT, BEAT * 0.45, 0.075)
    for (let half = 0; half < 8; half++) shaker(ctx, hiss, (t + half / 2) * BEAT, half % 2 === 0 ? 0.05 : 0.1)
  })
  for (const [beat, length, n] of TUNE) {
    note(ctx, 'sine', n, beat * BEAT, length * BEAT, 0.2)
    note(ctx, 'sine', n + 12, beat * BEAT, length * BEAT * 0.5, 0.04)
  }
  return ctx.startRendering()
}
