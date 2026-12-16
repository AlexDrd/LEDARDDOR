import { describe, expect, it } from 'vitest'
import { iconSize, tvManifest } from '@/lib/tv-app'

describe('tvManifest (appli « Écran télé » installée sur le téléphone qui sert d’écran)', () => {
  const m = tvManifest()
  it('s’ouvre sur /tv, en plein écran, à l’horizontale', () => {
    expect(m.start_url).toBe('/tv')
    expect(m.scope).toBe('/tv')
    expect(m.display).toBe('fullscreen')
    expect(m.orientation).toBe('landscape')
  })
  it('icônes 192 et 512 exigées par Chrome pour l’installation', () => {
    expect(m.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512'])
    expect(m.icons.every((i) => i.type === 'image/png')).toBe(true)
  })
})

describe('iconSize', () => {
  it('tailles prévues', () => {
    expect(iconSize('192')).toBe(192)
    expect(iconSize('512')).toBe(512)
  })
  it('autre valeur : refusée', () => {
    expect(iconSize('4096')).toBeNull()
    expect(iconSize('abc')).toBeNull()
  })
})
