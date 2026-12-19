/**
 * Force d'un son telle que l'oreille la ressent, en décibels relatifs. La mesure de la norme (voir loudness.ts) additionne l'énergie ;
 * l'oreille, elle, additionne des bandes : à énergie égale, un son étalé ou perçant paraît plus fort qu'un son ramassé dans une seule bande.
 * Modèle simplifié de Zwicker : 24 bandes, courbe d'audition, débordement d'une bande sur ses voisines, loi de puissance.
 */
const EDGES = [20, 100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700, 9500, 12000, 15500]
/** Sensibilité de l'oreille par bande (dB, 0 à 1 kHz), à un volume de télé. */
const HEARING = [-24, -11, -7, -4, -3, -2, -1, 0, 0, 0, 0, 0, 1, 1, 2, 4, 5, 5, 4, 1, -3, -7, -9, -10]
const POWER = 0.3
const UP = 10 ** -0.8
const DOWN = 10 ** -2.5

/** Transformée de Fourier sur place (taille : puissance de 2). */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { const r = re[i]; re[i] = re[j]; re[j] = r; const m = im[i]; im[i] = im[j]; im[j] = m }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len)
      const s = Math.sin((-2 * Math.PI * k) / len)
      for (let a = k; a < n; a += len) {
        const b = a + half
        const r = re[b] * c - im[b] * s
        const m = re[b] * s + im[b] * c
        re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m
      }
    }
  }
}

/** -Infinity : silence. Monter le son de x dB monte la mesure de x. */
export function earLevel(channels: Float32Array[], rate: number): number {
  const total = channels[0]?.length ?? 0
  const size = 2 ** Math.round(Math.log2(rate * 0.043))
  const hop = size / 2
  const bandOf = Array.from({ length: hop }, (_, k) => EDGES.findIndex((e, b) => (k * rate) / size >= e && (k * rate) / size < (EDGES[b + 1] ?? 0)))
  const ear = HEARING.map((db) => 10 ** (db / 10))
  const frames: number[] = []
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let at = 0; at < total; at += hop) {
    const bands = new Float64Array(ear.length)
    for (const c of channels) {
      im.fill(0)
      for (let i = 0; i < size; i++) re[i] = (c[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
      fft(re, im)
      for (let k = 1; k < hop; k++) if (bandOf[k] >= 0) bands[bandOf[k]] += ((re[k] ** 2 + im[k] ** 2) * ear[bandOf[k]]) / (size * size * channels.length)
    }
    for (let b = 1; b < bands.length; b++) bands[b] += bands[b - 1] * UP
    for (let b = bands.length - 2; b >= 0; b--) bands[b] += bands[b + 1] * DOWN
    frames.push(bands.reduce((s, e) => s + e ** POWER, 0))
  }
  // Lissé sur 0,2 s environ ; on juge un son sur ses passages forts.
  const heard = frames.map((_, i) => { const w = frames.slice(Math.max(0, i - 4), i + 5); return w.reduce((s, x) => s + x, 0) / w.length }).sort((a, b) => b - a)
  const top = heard.slice(0, Math.max(1, Math.ceil(heard.length * 0.2)))
  const force = top.reduce((s, x) => s + x, 0) / (top.length || 1)
  return force > 0 ? (10 * Math.log10(force)) / POWER : -Infinity
}
