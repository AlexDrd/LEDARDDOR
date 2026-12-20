import { describe, expect, it } from 'vitest'
import { WRONG_GAP_MS, emptyReactions, givesAway, isSoundSlot, parseSlot, wheelDefaultSound, wheelDiskSlot, wheelSlot, wheelSoundSlot, wrongFxText } from '@/lib/ambiance'
import { cutMono, encodeWav, soundBounds } from '@/lib/wav'
import { DEFAULT_WHEEL } from '@/lib/wheel'
import { checkAmbianceUpload } from '@/server/ambiance'
import { isPhone } from '@/client/presentation'
import { AWKWARD_VARIANTS, awkwardCrowd, awkwardSpot, awkwardVariant, isFlipped } from '@/components/AwkwardFace'

const base = { text: 'mimion rinner', accepted: ['Mimie Renner', 'Jérémy Mathy'], draw: 0.1, now: 100_000 }

describe('singe gêné', () => {
  it('montre une mauvaise réponse, même ressemblante', () => {
    expect(wrongFxText(base)).toBe('mimion rinner')
  })
  it('ne montre jamais une réponse à une ou deux lettres près, ni les mots inversés', () => {
    expect(givesAway('mimie rener', base.accepted)).toBe(true)
    expect(givesAway('Renner Mimie', base.accepted)).toBe(true)
    expect(givesAway('Irak', ['Cuba'])).toBe(false)
  })
  it('seulement de temps en temps, et jamais deux fois de suite', () => {
    expect(wrongFxText({ ...base, draw: 0.7 })).toBeNull()
    expect(wrongFxText({ ...base, lastAt: base.now - WRONG_GAP_MS + 1 })).toBeNull()
    expect(wrongFxText({ ...base, lastAt: base.now - WRONG_GAP_MS })).toBe('mimion rinner')
    // Swap Face : sans pause, mais toujours une fois sur deux.
    expect(wrongFxText({ ...base, gapMs: 0, lastAt: base.now })).toBe('mimion rinner')
    expect(wrongFxText({ ...base, gapMs: 0, draw: 0.7 })).toBeNull()
  })
  it('change de variante à chaque apparition, et regarde toujours la réponse', () => {
    expect(new Set(AWKWARD_VARIANTS.map((_, i) => awkwardVariant(i + 1).id)).size).toBe(AWKWARD_VARIANTS.length)
    expect(awkwardVariant(AWKWARD_VARIANTS.length + 1)).toBe(AWKWARD_VARIANTS[0])
    expect(isFlipped({ side: 'left' }, true)).toBe(false) // à gauche, regarde déjà à droite
    expect(isFlipped({ side: 'right' }, true)).toBe(true)
    expect(isFlipped({ side: 'left', hanging: true }, true)).toBe(true) // le demi-tour inverse le regard
  })
  it('le singe seul surgit de partout : toute la surface, tous les bords, tirage stable', () => {
    const spots = Array.from({ length: 400 }, (_, i) => awkwardSpot(i + 1, 1797750000000 + i * 12345))
    expect(new Set(spots.map((s) => `${Math.floor(s.x / 25)}:${Math.floor(s.y / 25)}`)).size).toBe(16)
    expect(new Set(spots.map((s) => s.from)).size).toBe(4)
    for (const s of spots) {
      expect(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100).toBe(true)
      expect(s.variant.side).toBe(s.x < 50 ? 'left' : 'right') // il regarde toujours vers l'intérieur
      if (s.variant.hanging) expect(s.from).toBe('top')
    }
    expect(awkwardSpot(3, 1797750000000)).toEqual(awkwardSpot(3, 1797750000000))
    // Juste Prix : variante au hasard parmi toutes.
    expect(new Set(Array.from({ length: 300 }, (_, i) => awkwardSpot(1, 1797750000000 + i * 777, true).variant.id)).size).toBe(AWKWARD_VARIANTS.length)
    // Même numéro dans une autre partie : pas au même endroit.
    expect(awkwardSpot(3, 1797750000000).x).not.toBe(awkwardSpot(3, 1797750012345).x)
  })
  it('à chaque fois : ni tirage ni pause ; texte vide quand il donnerait la réponse', () => {
    const always = { ...base, always: true, draw: 0.99, lastAt: base.now - 1 }
    expect(wrongFxText(always)).toBe('mimion rinner')
    expect(wrongFxText({ ...always, text: 'mimie rener' })).toBe('')
    expect(wrongFxText({ ...always, text: ' ?! ' })).toBe('')
  })
  it('foule de singes : couvre tout l’écran, sans deux voisins pareils', () => {
    const crowd = awkwardCrowd(1)
    for (const [x, y] of [[0, 0], [50, 0], [0, 50], [50, 50]]) {
      expect(crowd.filter((h) => h.x >= x && h.x < x + 50 && h.y >= y && h.y < y + 50).length).toBeGreaterThanOrEqual(4)
    }
    expect(crowd.every((h, i) => i === 0 || h.variant.id !== crowd[i - 1].variant.id)).toBe(true)
    expect(crowd.every((h) => h.variant.side === (h.x < 50 ? 'left' : 'right'))).toBe(true)
    expect(awkwardCrowd(1)).toEqual(crowd)
    expect(awkwardCrowd(2)).not.toEqual(crowd)
  })
  it('ignore le vide et coupe les romans', () => {
    expect(wrongFxText({ ...base, text: ' ?! ' })).toBeNull()
    expect(wrongFxText({ ...base, text: 'blabla '.repeat(20) })!.length).toBeLessThanOrEqual(40)
  })
})

describe('sons', () => {
  it('roue : sans son à elle, seule une case à points perdus en joue un', () => {
    const by = (id: string) => wheelDefaultSound(DEFAULT_WHEEL.cases.find((s) => s.id === id)!.effect)
    expect(['moins1', 'moins3', 'relance', 'plus1', 'rien', 'coeur'].map(by)).toEqual(['perdu', 'perdu', null, null, null, null])
  })
  it('emplacements et types de fichiers connus seulement', () => {
    expect(parseSlot('perdu')).toBe('perdu')
    expect(parseSlot('choc')).toBe('choc')
    expect(checkAmbianceUpload('reaction-4', 'image/webp', 10).ok).toBe(true)
    expect(parseSlot('reaction-30')).toBe('reaction-30')
    expect(parseSlot('reaction-31')).toBeNull()
    expect(parseSlot('../autre')).toBeNull()
    expect(checkAmbianceUpload('perdu', 'audio/wav', 10).ok).toBe(true)
    expect(checkAmbianceUpload('perdu', 'text/html', 10).ok).toBe(false)
    expect(checkAmbianceUpload('singe', 'audio/wav', 10).ok).toBe(false)
    expect(checkAmbianceUpload('singe', 'image/jpeg', 10).ok).toBe(true)
  })
  it('importe plusieurs réactions : seulement dans les places libres encore vides', () => {
    expect(emptyReactions({})).toHaveLength(27)
    expect(emptyReactions({ 'reaction-4': 1, 'reaction-6': 1 }).slice(0, 2)).toEqual(['reaction-5', 'reaction-7'])
  })
  it('roue : une image et un son par case, y compris les cases ajoutées', () => {
    expect([wheelSlot('plus1'), wheelSlot('singe'), wheelSoundSlot('vol'), wheelSoundSlot('relance')]).toEqual(['roue-plus1', 'singe', 'son-vol', 'relance'])
    expect([wheelDiskSlot('plus1'), wheelDiskSlot('singe')].map(parseSlot)).toEqual(['disque-plus1', 'disque-singe'])
    expect(checkAmbianceUpload('disque-plus1', 'image/png', 10).ok).toBe(true)
    expect(checkAmbianceUpload('disque-plus1', 'audio/wav', 10).ok).toBe(false)
    expect(isSoundSlot('son-vol')).toBe(true)
    expect(checkAmbianceUpload('son-vol', 'image/png', 10).ok).toBe(false)
    expect(parseSlot('son-c1a2b')).toBe('son-c1a2b')
    expect(parseSlot('roue-moins3')).toBe('roue-moins3')
    for (const bad of ['roue', 'roue-', 'roue-../x', 'roue-A', 'son-a/b', `roue-${'a'.repeat(30)}`, 3]) expect(parseSlot(bad)).toBeNull()
    expect(checkAmbianceUpload('roue-moins3', 'image/gif', 10).ok).toBe(true)
  })
  it('coupe, mélange en mono et remet à plein volume', () => {
    const l = new Float32Array(1000).fill(0.2)
    const out = cutMono([l, l], 1000, 0.2, 0.7)
    expect(out.length).toBe(500)
    expect(out[250]).toBeCloseTo(0.95)
    expect(out[0]).toBe(0)
  })
  it('retire les blancs autour du son', () => {
    const c = new Float32Array(1000)
    c.fill(0.5, 400, 600)
    const b = soundBounds([c], 1000)
    expect(b.start).toBeCloseTo(0.37)
    expect(b.end).toBeCloseTo(0.699)
    expect(soundBounds([new Float32Array(1000)], 1000)).toEqual({ start: 0, end: 1 })
  })
  it('écrit un WAV valide', () => {
    const v = new DataView(encodeWav(new Float32Array([0, 1, -2]), 44100))
    expect(v.byteLength).toBe(50)
    expect(v.getUint32(24, true)).toBe(44100)
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([0, 32767, -32767])
  })
})

it('bouton Installer : téléphone seulement', () => {
  expect(isPhone(384, 832, true)).toBe(true)
  expect(isPhone(1920, 1080, false)).toBe(false)
  expect(isPhone(1097, 617, false)).toBe(false) // PC agrandi à 175 %
  expect(isPhone(1920, 1080, true)).toBe(false) // PC tactile, télé
})
