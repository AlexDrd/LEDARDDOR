import { useEffect, useState, useSyncExternalStore } from 'react'
import { ambiancePath, isSoundSlot, type AmbianceSlot, type AmbianceVersions, type ImageSlot, type SoundSlot } from '@/lib/ambiance'
import { unlockAudio } from './audio'
import { renderElevator } from './elevator'
import { mediaUrl } from './media'
import { levelSound } from '@/lib/loudness'
import { jinglePath, type TeamJingle } from '@/lib/jingle'

const buffers = new Map<SoundSlot, AudioBuffer>()
type Pictures = Partial<Record<ImageSlot, string>>
const NONE: Pictures = {}
/** Largeur sur hauteur des images chargées : les cadres de la roue épousent chaque image sans la couper. */
const ratios = new Map<string, number>()
export const pictureRatio = (url: string): number => ratios.get(url) ?? 1
let pictures: Pictures = NONE
const listeners = new Set<() => void>()
function setPictures(next: Pictures) {
  pictures = next
  listeners.forEach((l) => l())
}

/** Règle un son décodé à la force commune : aucun ne hurle, aucun ne se perd. */
export function levelBuffer(b: AudioBuffer): AudioBuffer {
  levelSound(Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), b.sampleRate)
  return b
}

export const ambianceUrl = (slot: AmbianceSlot, version: number) => `${mediaUrl(ambiancePath(slot))}?v=${version}`

/** Dernière liste reçue ; `null` : pas encore. */
let known: AmbianceVersions | null = null
const failed = new Set<ImageSlot>()

/** Image d'un emplacement : son adresse ; `null` s'il n'y en a pas (montrer celle d'origine) ; `undefined` tant qu'on ne sait pas encore. */
export function pictureState(slot: ImageSlot): string | null | undefined {
  return pictures[slot] ?? (failed.has(slot) || (known && known[slot] === undefined) ? null : undefined)
}

const RETRY_MS = [500, 1500, 4000]
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Un réseau de téléphone rate parfois une demande : on réessaie avant de renoncer. */
async function withRetry<T>(job: () => Promise<T>): Promise<T> {
  for (const wait of RETRY_MS) {
    try {
      return await job()
    } catch {
      await sleep(wait)
    }
  }
  return job()
}

async function loadPicture(url: string): Promise<void> {
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('image'))
    img.src = url
  })
  // Décodée d'avance pour s'afficher d'un coup ; un navigateur en arrière-plan peut ne jamais répondre.
  await Promise.race([img.decode().catch(() => {}), sleep(1000)])
  ratios.set(url, img.naturalWidth / img.naturalHeight || 1)
}

/**
 * Charge les sons et les images choisis par l'organisateur ; ce qui manque garde sa version d'origine.
 * `only` : ces images seulement, sans toucher au son (téléphones des joueurs).
 */
export async function preloadAmbiance(only?: ImageSlot[]): Promise<void> {
  const ctx = only ? null : unlockAudio()
  let versions: AmbianceVersions
  try {
    versions = await withRetry(async () => {
      const res = await fetch('/api/ambiance', { cache: 'no-store' })
      if (!res.ok) throw new Error(`liste ${res.status}`)
      return (await res.json()) as AmbianceVersions
    })
  } catch (e) {
    console.warn('Ambiance indisponible', e)
    if (only) only.forEach((slot) => failed.add(slot))
    else known ??= {}
    setPictures({ ...pictures })
    return
  }
  known = versions
  if (only) {
    only.forEach((slot) => failed.delete(slot))
    setPictures({ ...pictures })
  } else {
    buffers.clear()
    failed.clear()
    setPictures(NONE)
  }
  const entries = (Object.entries(versions) as [AmbianceSlot, number][]).filter(([slot]) => !only || (only as AmbianceSlot[]).includes(slot))
  await Promise.all(entries.map(async ([slot, version]) => {
    const url = ambianceUrl(slot, version)
    try {
      if (!isSoundSlot(slot)) {
        if (pictures[slot] === url) return
        // Publiée une fois chargée : jamais de case vide sur la roue.
        await withRetry(() => loadPicture(url))
        // Remplacée ou retirée entre-temps : la liste la plus récente a raison.
        if (known?.[slot] === version) setPictures({ ...pictures, [slot]: url })
      } else if (ctx) {
        const data = await withRetry(async () => {
          const res = await fetch(url)
          if (!res.ok) throw new Error(`son ${res.status}`)
          return res.arrayBuffer()
        })
        buffers.set(slot, levelBuffer(await ctx.decodeAudioData(data)))
      }
    } catch (e) {
      console.warn(`${slot} indisponible`, e)
      if (!isSoundSlot(slot)) {
        failed.add(slot)
        setPictures({ ...pictures })
      }
    }
  }))
}

const subscribePictures = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

/** `pictureState`, suivi en direct. */
export function usePicture(slot: ImageSlot | null): string | null | undefined {
  return useSyncExternalStore(subscribePictures, () => (slot ? pictureState(slot) : null), () => undefined)
}

const blobs = new Map<string, Promise<Blob>>()
function pictureBlob(url: string): Promise<Blob> {
  const known = blobs.get(url)
  if (known) return known
  const loading = withRetry(async () => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`image ${res.status}`)
    return res.blob()
  })
  loading.catch(() => blobs.delete(url))
  blobs.set(url, loading)
  return loading
}

/**
 * Adresse neuve pour une image : un GIF repart de sa première image quand on l'affiche, donc en même temps que son son
 * (le navigateur continue sinon l'animation là où elle en était). `round` : en changer la fait repartir.
 */
export function useFreshPicture(url: string | undefined, round: number): string | undefined {
  const [fresh, setFresh] = useState<{ of: string; src: string } | null>(null)
  useEffect(() => {
    if (!url) return
    let gone = false
    let made: string | null = null
    pictureBlob(url).then((blob) => {
      if (gone) return
      made = URL.createObjectURL(blob)
      setFresh({ of: url, src: made })
    }, () => {}) // l'adresse ordinaire suffit
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [url, round])
  return fresh && fresh.of === url ? fresh.src : url
}

/** Images de l'organisateur (singe gêné, cases de la roue) déjà chargées ; absente : la version d'origine. */
export function useAmbiancePictures(): Pictures {
  return useSyncExternalStore(
    subscribePictures,
    () => pictures,
    () => NONE,
  )
}

/** L'oreille entend peu les petites baisses : la courbe rend chaque cran audible. */
const curve = (percent: number) => (percent / 100) ** 1.7

/** Volume général, réglé depuis la télécommande : tous les sons passent par lui. */
let masterVolume = 100
/** Plus fort que cela, une crête commence à être arrondie ; un son joué à 100 % ou moins n'est presque pas touché. */
const SOFT_FROM = 0.8
const SOFT_TOP = 0.99
/** Entrée la plus forte que la courbe sait traiter (au-delà : le maximum). */
const SOFT_RANGE = 4
let softCurve: Float32Array<ArrayBuffer> | null = null
/**
 * Au-dessus de 100 %, les crêtes dépasseraient ce que la télé sait rendre et le son grésillerait : elles sont arrondies
 * en douceur. Mesuré à 200 % : 6 dB de plus à l'oreille (un limiteur n'en donnait que 2).
 */
function softTop(ctx: AudioContext): AudioNode {
  softCurve ??= Float32Array.from({ length: 8193 }, (_, n) => {
    const x = (n / 4096 - 1) * SOFT_RANGE
    const a = Math.abs(x)
    const room = SOFT_TOP - SOFT_FROM
    return Math.sign(x) * (a < SOFT_FROM ? a : SOFT_FROM + room * Math.tanh((a - SOFT_FROM) / room))
  })
  const scale = ctx.createGain()
  scale.gain.value = 1 / SOFT_RANGE
  const shaper = ctx.createWaveShaper()
  shaper.curve = softCurve
  shaper.oversample = '4x'
  scale.connect(shaper).connect(ctx.destination)
  return scale
}
let master: { ctx: AudioContext; gain: GainNode } | null = null
function output(ctx: AudioContext): GainNode {
  if (master?.ctx === ctx) return master.gain
  const gain = ctx.createGain()
  gain.gain.value = curve(masterVolume)
  gain.connect(softTop(ctx))
  master = { ctx, gain }
  return gain
}

/** Change le volume de tous les sons, y compris celui qui joue, sans à-coup. */
export function setMasterVolume(percent: number): void {
  masterVolume = percent
  if (!master) return
  const { ctx, gain } = master
  gain.gain.cancelScheduledValues(ctx.currentTime)
  gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(curve(percent), ctx.currentTime + 0.2)
}

/** Attend que le son soit autorisé ; autorisé trop tard, on ne joue rien (pas de sons empilés au premier clic). */
async function withAudio(play: (ctx: AudioContext) => void | Promise<void>): Promise<void> {
  const ctx = unlockAudio()
  if (!ctx) return
  const asked = performance.now()
  try {
    if (ctx.state !== 'running') await ctx.resume()
    if (performance.now() - asked < 1500) await play(ctx)
  } catch (e) {
    console.warn('Son bloqué', e)
  }
}

/** Joue le son de l'emplacement : celui de l'organisateur, sinon celui d'origine. */
export function playAmbiance(slot: SoundSlot): void {
  void withAudio((ctx) => {
    const buffer = buffers.get(slot)
    if (buffer) playBuffer(ctx, buffer)
    else return playDefault(ctx, slot)
  })
}

let stopCase: () => void = () => {}
/** Éteint en douceur le son de case en cours : une musique ne déborde pas sur la question suivante. */
export const stopCaseSound = (): void => stopCase()

/** Son d'une case de la roue ; sans le sien, celui de remplacement (null : aucun). Un seul à la fois. */
export function playCaseSound(own: SoundSlot, fallback: SoundSlot | null): void {
  stopCase()
  stopCase = () => {}
  const slot = buffers.has(own) ? own : fallback
  if (!slot) return
  if (!buffers.has(slot)) return playAmbiance(slot)
  let stopped = false
  let fade = () => {}
  void withAudio((ctx) => {
    const buffer = buffers.get(slot)
    if (stopped || !buffer) return
    const src = ctx.createBufferSource()
    const gain = ctx.createGain()
    src.buffer = buffer
    src.connect(gain).connect(output(ctx))
    src.start()
    fade = () => {
      gain.gain.setValueAtTime(1, ctx.currentTime)
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1)
      src.stop(ctx.currentTime + 1)
    }
  })
  stopCase = () => {
    if (stopped) return
    stopped = true
    fade()
  }
}

export function playDefaultSound(slot: SoundSlot): void {
  void withAudio((ctx) => playDefault(ctx, slot))
}

export function playBuffer(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.connect(output(ctx))
  src.start()
  return src
}

/** Les cases de la roue n'ont pas de son d'origine : elles attendent celui de l'organisateur. */
export const hasDefaultSound = (slot: SoundSlot) => slot !== 'relance' && !slot.startsWith('son-')

/** Sons d'origine, calculés une seule fois et réglés à la même force que les autres. */
const synths = new Map<SoundSlot, Promise<AudioBuffer>>()
function synth(slot: 'perdu' | 'rappel', rate: number): Promise<AudioBuffer> {
  const ready = synths.get(slot)
  if (ready) return ready
  const off = new OfflineAudioContext(1, Math.round(3.4 * rate), rate)
  if (slot === 'perdu') faaah(off)
  else foghorn(off)
  const made = off.startRendering().then(levelBuffer)
  synths.set(slot, made)
  return made
}

async function playDefault(ctx: AudioContext, slot: SoundSlot): Promise<void> {
  if (slot === 'perdu' || slot === 'rappel') playBuffer(ctx, await synth(slot, ctx.sampleRate))
  else if (slot === 'ascenseur') void elevatorLoop(ctx.sampleRate).then((b) => { loopPreview?.stop(); loopPreview = playBuffer(ctx, b) })
}

let loopPreview: AudioBufferSourceNode | null = null
let loop: Promise<AudioBuffer> | null = null
/** Calculée une seule fois, à la première demande. */
const elevatorLoop = (rate: number): Promise<AudioBuffer> => (loop ??= renderElevator(rate))

/** Musique d'ascenseur en fond, en boucle, à `level` % ; renvoie de quoi changer le volume et l'arrêter, en douceur. */
export function startElevator(level: number): { setLevel: (level: number) => void; stop: () => void } {
  let wanted = level
  let apply: (() => void) | null = null
  let stopped = false
  let fadeOut: (() => void) | null = null
  void withAudio(async (ctx) => {
    const own = buffers.get('ascenseur')
    const buffer = own ?? (await elevatorLoop(ctx.sampleRate))
    if (stopped) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const gain = ctx.createGain()
    // En fond : la salle doit pouvoir réfléchir (un son importé est remis à plein volume, donc baissé ici).
    const volume = own ? 0.3 : 0.55
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(volume * curve(wanted), ctx.currentTime + 2)
    apply = () => {
      const t = ctx.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(gain.gain.value, t)
      gain.gain.linearRampToValueAtTime(volume * curve(wanted), t + 0.3)
    }
    src.connect(gain).connect(output(ctx))
    src.start()
    fadeOut = () => fadeAndStop(ctx, src, gain, 0.5)
  })
  return {
    setLevel: (v) => { wanted = v; if (!stopped) apply?.() },
    stop: () => { stopped = true; fadeOut?.() },
  }
}

/** Adresse du cri d'une équipe (la date change l'adresse : jamais l'ancien cri en cache). */
export const jingleUrl = (j: TeamJingle): string => `${mediaUrl(jinglePath(j.file))}?v=${j.at}`

const jingles = new Map<string, Promise<AudioBuffer | null>>()
export function preloadJingle(url: string): Promise<AudioBuffer | null> {
  const known = jingles.get(url)
  if (known) return known
  const loading = (async () => {
    const ctx = unlockAudio()
    if (!ctx) return null
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(String(res.status))
      return levelBuffer(await ctx.decodeAudioData(await res.arrayBuffer()))
    } catch (e) {
      console.warn('Cri d’équipe indisponible', e)
      jingles.delete(url) // nouvel essai la prochaine fois
      return null
    }
  })()
  jingles.set(url, loading)
  return loading
}

/** Joue un cri d'équipe, dont la fin s'éteint doucement ; `stop` l'arrête en fondu (`fade` secondes), `setLevel` règle son volume (en %), même en cours. */
export function playJingle(url: string, fade = 0.1): { stop: () => void; setLevel: (level: number) => void } {
  let stopped = false
  let wanted = 100
  let loud: GainNode | null = null
  let fadeOut: (() => void) | null = null
  void withAudio(async (ctx) => {
    const buffer = await preloadJingle(url)
    if (!buffer || stopped) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const gain = ctx.createGain()
    const end = ctx.currentTime + buffer.duration
    gain.gain.setValueAtTime(1, end - Math.min(0.8, buffer.duration * 0.25))
    gain.gain.linearRampToValueAtTime(0, end)
    loud = ctx.createGain()
    loud.gain.value = curve(wanted)
    src.connect(gain).connect(loud).connect(output(ctx))
    src.start()
    fadeOut = () => fadeAndStop(ctx, src, gain, fade)
  })
  return {
    stop: () => { stopped = true; fadeOut?.() },
    setLevel: (level) => { wanted = level; if (loud) loud.gain.value = curve(level) },
  }
}

function fadeAndStop(ctx: AudioContext, src: AudioBufferSourceNode, gain: GainNode, seconds: number) {
  const t = ctx.currentTime
  const level = gain.gain.value
  gain.gain.cancelScheduledValues(t)
  gain.gain.setValueAtTime(level, t)
  gain.gain.linearRampToValueAtTime(0, t + seconds)
  src.stop(t + seconds + 0.05)
}

/** « Faaaah ! » désabusé : un souffle (f), puis une voix de synthèse sur « a » qui retombe, avec un peu d'écho. */
function faaah(ctx: BaseAudioContext) {
  const t = ctx.currentTime + 0.02
  const out = ctx.createGain()
  out.gain.value = 0.9
  out.connect(ctx.destination)
  const echo = ctx.createDelay(1)
  echo.delayTime.value = 0.16
  const feedback = ctx.createGain()
  feedback.gain.value = 0.35
  out.connect(echo)
  echo.connect(feedback)
  feedback.connect(echo)
  feedback.connect(ctx.destination)

  const noise = ctx.createBufferSource()
  const hiss = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.2), ctx.sampleRate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise.buffer = hiss
  const high = ctx.createBiquadFilter()
  high.type = 'highpass'
  high.frequency.value = 3000
  const breath = ctx.createGain()
  breath.gain.setValueAtTime(0.35, t)
  breath.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
  noise.connect(high).connect(breath).connect(out)
  noise.start(t)

  const voice = ctx.createOscillator()
  voice.type = 'sawtooth'
  voice.frequency.setValueAtTime(250, t + 0.1)
  voice.frequency.linearRampToValueAtTime(285, t + 0.3)
  voice.frequency.exponentialRampToValueAtTime(130, t + 1.4)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, t + 0.1)
  env.gain.linearRampToValueAtTime(1, t + 0.17)
  env.gain.setValueAtTime(1, t + 0.9)
  env.gain.linearRampToValueAtTime(0, t + 1.45)
  // Formants de la voyelle « a ».
  for (const [freq, q, gain] of [[750, 7, 1], [1150, 9, 0.6], [2500, 10, 0.3]] as const) {
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.value = gain
    voice.connect(f).connect(g).connect(env)
  }
  env.connect(out)
  voice.start(t + 0.1)
  voice.stop(t + 1.5)
}

/** Gros bouton mécanique : « clac » à l'enfoncement, « clic » plus léger quand il remonte. */
export function playButton(down: boolean): void {
  void withAudio((ctx) => {
    const t = ctx.currentTime + 0.005
    const noise = ctx.createBufferSource()
    const burst = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.03), ctx.sampleRate)
    const data = burst.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
    noise.buffer = burst
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = down ? 1900 : 3200
    const snap = ctx.createGain()
    snap.gain.value = down ? 1.4 : 0.7
    noise.connect(band).connect(snap).connect(ctx.destination)
    noise.start(t)
    // Le corps du bouton qui tape au fond.
    const thud = ctx.createOscillator()
    thud.frequency.setValueAtTime(down ? 190 : 320, t)
    thud.frequency.exponentialRampToValueAtTime(down ? 70 : 180, t + 0.06)
    const body = ctx.createGain()
    body.gain.setValueAtTime(down ? 0.7 : 0.2, t)
    body.gain.exponentialRampToValueAtTime(0.001, t + (down ? 0.09 : 0.05))
    thud.connect(body).connect(ctx.destination)
    thud.start(t)
    thud.stop(t + 0.1)
  })
}

/** Corne de bateau : deux coups graves, un court puis un long. */
function foghorn(ctx: BaseAudioContext) {
  const t = ctx.currentTime + 0.02
  for (const [start, length] of [[0, 0.8], [1.05, 2.1]] as const) {
    const a = t + start
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 620
    low.Q.value = 2
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, a)
    env.gain.linearRampToValueAtTime(0.42, a + 0.09)
    env.gain.setValueAtTime(0.42, a + length - 0.2)
    env.gain.linearRampToValueAtTime(0, a + length)
    low.connect(env).connect(ctx.destination)
    for (const f of [110, 111.2, 138.6, 220]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f * 0.94, a)
      o.frequency.linearRampToValueAtTime(f, a + 0.15)
      const g = ctx.createGain()
      g.gain.value = 0.5
      o.connect(g).connect(low)
      o.start(a)
      o.stop(a + length + 0.02)
    }
  }
}
