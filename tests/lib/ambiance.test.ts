import { describe, expect, it } from 'vitest'
import { WHEEL_PICTURES, WRONG_GAP_MS, givesAway, parseSlot, wheelSlot, wrongFxText } from '@/lib/ambiance'
import { cutMono, encodeWav, soundBounds } from '@/lib/wav'
import { WHEEL_SEGMENTS, wheelSound } from '@/lib/wheel'
import { checkAmbianceUpload } from '@/server/ambiance'
import { isPhone } from '@/client/presentation'
import { AWKWARD_VARIANTS, awkwardVariant, isFlipped } from '@/components/AwkwardFace'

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
  })
  it('change de variante à chaque apparition, et regarde toujours la réponse', () => {
    expect(new Set(AWKWARD_VARIANTS.map((_, i) => awkwardVariant(i + 1).id)).size).toBe(AWKWARD_VARIANTS.length)
    expect(awkwardVariant(AWKWARD_VARIANTS.length + 1)).toBe(AWKWARD_VARIANTS[0])
    expect(isFlipped({ side: 'left' }, true)).toBe(false) // à gauche, regarde déjà à droite
    expect(isFlipped({ side: 'right' }, true)).toBe(true)
    expect(isFlipped({ side: 'left', hanging: true }, true)).toBe(true) // le demi-tour inverse le regard
  })
  it('ignore le vide et coupe les romans', () => {
    expect(wrongFxText({ ...base, text: ' ?! ' })).toBeNull()
    expect(wrongFxText({ ...base, text: 'blabla '.repeat(20) })!.length).toBeLessThanOrEqual(40)
  })
})

describe('sons', () => {
  it('roue : points perdus et « on s’accroche » seulement', () => {
    const by = (id: string) => wheelSound(WHEEL_SEGMENTS.find((s) => s.id === id)!)
    expect(['moins1', 'moins3', 'relance', 'plus1', 'rien', 'coeur'].map(by)).toEqual(['perdu', 'perdu', 'relance', null, null, null])
  })
  it('emplacements et types de fichiers connus seulement', () => {
    expect(parseSlot('perdu')).toBe('perdu')
    expect(parseSlot('choc')).toBe('choc')
    expect(checkAmbianceUpload('reaction-4', 'image/webp', 10).ok).toBe(true)
    expect(parseSlot('../autre')).toBeNull()
    expect(checkAmbianceUpload('perdu', 'audio/wav', 10).ok).toBe(true)
    expect(checkAmbianceUpload('perdu', 'text/html', 10).ok).toBe(false)
    expect(checkAmbianceUpload('singe', 'audio/wav', 10).ok).toBe(false)
    expect(checkAmbianceUpload('singe', 'image/jpeg', 10).ok).toBe(true)
  })
  it('images de la roue : une par libellé, partagée par les cases identiques', () => {
    expect(WHEEL_PICTURES).toHaveLength(WHEEL_SEGMENTS.length - 1)
    expect(wheelSlot(WHEEL_SEGMENTS.find((s) => s.id === 'plus1b')!)).toBe('roue-plus1')
    expect(parseSlot('roue-moins3')).toBe('roue-moins3')
    expect(parseSlot('roue-inconnue')).toBeNull()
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
