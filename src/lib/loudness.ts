import { earLevel } from './ear'

/**
 * Tous les sons à la même force ressentie. Régler la crête ne suffit pas : une voix posée et un cri saturé
 * ont la même crête, mais le second paraît deux fois plus fort. Mesure de la norme audiovisuelle (ITU-R BS.1770).
 */
export const TARGET_LUFS = -14
/** Même force, mesurée par `earLevel` (un son courant à TARGET_LUFS). */
export const EAR_TARGET = 6.2
/** Écart permis entre les deux mesures (dB). */
const MAX_EAR_DB = 4
const CEILING = 0.97
/** Crêtes rabotées d'autant au plus (dB) : au-delà, le son s'abîmerait ; il reste alors un peu plus faible. */
const MAX_SQUASH_DB = 9
/** Graves de moins en moins comptés sous cette fréquence (Hz) : une télé les rend mal, un son qui en est plein y paraîtrait faible. Compromis avec une vraie enceinte. */
const SPEAKER_CUT = 100
const NORM_CUT = 38.13547087602444
/** Écarts à l'intérieur d'un son : réduits de cette part, dans ces limites (dB). */
const EVEN = 0.65
const MAX_LIFT_DB = 9
const MAX_DIP_DB = 6
/** Presque muet : on ne gonfle pas le souffle. */
const SILENCE_LUFS = -50

const amp = (db: number) => 10 ** (db / 20)

type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number]
/** Filtres qui imitent l'oreille : aigus un peu relevés, extrêmes graves ignorés. */
function earFilters(rate: number, cut: number): [Biquad, Biquad] {
  const k = Math.tan((Math.PI * 1681.974450955533) / rate)
  const q = 0.7071752369554196
  const vh = amp(3.999843853973347)
  const vb = vh ** 0.4996667741545416
  const a = 1 + k / q + k * k
  const K = Math.tan((Math.PI * cut) / rate)
  const Q = 0.5003270373238773
  const A = 1 + K / Q + K * K
  return [
    [(vh + (vb * k) / q + k * k) / a, (2 * (k * k - vh)) / a, (vh - (vb * k) / q + k * k) / a, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a],
    [1, -2, 1, (2 * (K * K - 1)) / A, (1 - K / Q + K * K) / A],
  ]
}

const lufs = (power: number) => -0.691 + 10 * Math.log10(power)
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length

/** Puissance entendue par fenêtre de 400 ms, une toutes les 100 ms. */
function heardPower(channels: Float32Array[], rate: number, cut: number): number[] {
  const total = channels[0]?.length ?? 0
  if (total === 0) return []
  const hop = Math.max(1, Math.round(rate / 10))
  const hops = new Float64Array(Math.ceil(total / hop))
  for (const c of channels) {
    const [f, g] = earFilters(rate, cut)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let i = 0; i < total; i++) {
      const x = c[i]
      const y = f[0] * x + f[1] * x1 + f[2] * x2 - f[3] * y1 - f[4] * y2
      const z = g[0] * y + g[1] * y1 + g[2] * y2 - g[3] * z1 - g[4] * z2
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z
      hops[Math.floor(i / hop)] += (z * z) / channels.length
    }
  }
  const windows: number[] = []
  const last = Math.max(0, Math.floor(total / hop) - 4)
  for (let w = 0; w <= last; w++) {
    let energy = 0
    for (let h = w; h < Math.min(w + 4, hops.length); h++) energy += hops[h]
    windows.push(energy / Math.min(4 * hop, total - w * hop))
  }
  return windows
}

/** Moyenne des fenêtres, blancs ignorés. */
function integrated(windows: number[]): number {
  const heard = windows.filter((p) => lufs(p) > -70)
  if (heard.length === 0) return -Infinity
  const gate = lufs(mean(heard)) - 10
  return lufs(mean(heard.filter((p) => lufs(p) > gate)))
}

/** Force ressentie en LUFS, blancs ignorés (-Infinity : silence). `cut` : graves que l'enceinte ne rend pas (défaut : la norme). */
export function loudness(channels: Float32Array[], rate: number, cut = NORM_CUT): number {
  return integrated(heardPower(channels, rate, cut))
}

/**
 * Rapproche les passages faibles et les passages forts d'un même son : deux sons de même moyenne ne paraissent pas égaux
 * si l'un est régulier et l'autre plein de creux. Le gain glisse lentement (pas de pompage), les silences restent des silences.
 */
function evenOut(channels: Float32Array[], rate: number): void {
  const windows = heardPower(channels, rate, SPEAKER_CUT)
  const whole = integrated(windows)
  if (whole < SILENCE_LUFS) return
  const wanted = windows.map((p) => {
    const gap = p > 0 ? lufs(p) - whole : -Infinity
    if (gap >= 0) return -Math.min(MAX_DIP_DB, gap * EVEN)
    // Entre 18 et 30 dB plus bas, c'est de moins en moins un passage faible, de plus en plus du bruit de fond.
    const real = Math.min(1, Math.max(0, (gap + 30) / 12))
    return real === 0 ? 0 : Math.min(MAX_LIFT_DB, -gap * EVEN) * real
  })
  const smooth = wanted.map((_, w) => mean(wanted.slice(Math.max(0, w - 1), w + 2)))
  const hop = Math.max(1, Math.round(rate / 10))
  // Chaque gain vaut au milieu de sa fenêtre ; entre deux, en ligne droite.
  const gainAt = (i: number) => {
    const w = Math.min(smooth.length - 1, Math.max(0, i / hop - 2))
    const k = Math.floor(w)
    return amp(smooth[k] + ((smooth[k + 1] ?? smooth[k]) - smooth[k]) * (w - k))
  }
  const step = 32
  const total = channels[0].length
  for (let i = 0; i < total; i += step) {
    const g = gainAt(i)
    for (const c of channels) for (let j = i; j < Math.min(total, i + step); j++) c[j] *= g
  }
}

/** Multiplie par `gain` en retenant les crêtes en douceur, sans jamais saturer. */
function amplify(channels: Float32Array[], rate: number, gain: number): void {
  const total = channels[0].length
  const block = Math.max(1, Math.round(rate * 0.005))
  const n = Math.ceil(total / block)
  const need = new Float64Array(n).fill(1)
  for (let b = 0; b < n; b++) {
    let peak = 0
    for (const c of channels) for (let i = b * block; i < Math.min(total, (b + 1) * block); i++) peak = Math.max(peak, Math.abs(c[i]))
    if (peak * gain > CEILING) need[b] = CEILING / (peak * gain)
  }
  // Réduction aux bords de chaque tranche : jamais au-dessus de ce que demandent les deux tranches voisines.
  const at = new Float64Array(n + 1)
  for (let k = 0; k <= n; k++) at[k] = Math.min(need[Math.max(0, k - 1)], need[Math.min(n - 1, k)])
  for (let k = 1; k <= n; k++) at[k] = Math.min(at[k], at[k - 1] + 0.04) // retour en 0,1 s environ
  for (let k = n - 1; k >= 0; k--) at[k] = Math.min(at[k], at[k + 1] + 0.2) // anticipe la crête
  for (const c of channels) {
    for (let i = 0; i < total; i++) {
      const b = Math.floor(i / block)
      const t = (i - b * block) / block
      c[i] *= gain * (at[b] + (at[b + 1] - at[b]) * t)
    }
  }
}

/** Ramène un son à la force commune, sur place. */
export function levelSound(channels: Float32Array[], rate: number): void {
  evenOut(channels, rate)
  let peak = 0
  for (const c of channels) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]))
  let room = peak > 0 ? (CEILING / peak) * amp(MAX_SQUASH_DB) : 1
  // Raboter les crêtes affaiblit un peu le son : on rattrape en quelques passes.
  for (let pass = 0; pass < 4; pass++) {
    const now = loudness(channels, rate, SPEAKER_CUT)
    if (now < SILENCE_LUFS) return
    // La norme donne le niveau ; l'oreille corrige : un son perçant baisse, un son sourd ou étroit monte.
    const level = TARGET_LUFS - now
    const ear = EAR_TARGET - earLevel(channels, rate)
    const gain = Math.min(amp(Math.max(level - MAX_EAR_DB, Math.min(level + MAX_EAR_DB, ear))), room)
    if (Math.abs(gain - 1) < 0.02) return
    amplify(channels, rate, gain)
    room /= gain
  }
}
