import { describe, expect, it } from 'vitest'
import { clampCrop, cropRect, googleImagesUrl, outputSize, pickImageFile, slugFileName } from '@/client/image-tools'

const png = () => new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })

describe('cropRect', () => {
  it('plus grand carré centré', () => {
    expect(cropRect(2000, 1000, { zoom: 1, cx: 0.5, cy: 0.5 })).toEqual({ x: 500, y: 0, size: 1000 })
  })
  it('zoom 2', () => {
    expect(cropRect(1000, 2000, { zoom: 2, cx: 0.5, cy: 0.25 })).toEqual({ x: 250, y: 250, size: 500 })
  })
  it('ramené dans l\'image', () => {
    expect(cropRect(2000, 1000, { zoom: 1, cx: 0, cy: 0 })).toEqual({ x: 0, y: 0, size: 1000 })
    expect(cropRect(2000, 1000, { zoom: 1, cx: 1, cy: 1 })).toEqual({ x: 1000, y: 0, size: 1000 })
  })
})

describe('clampCrop', () => {
  it('borne le zoom', () => {
    expect(clampCrop(800, 600, { zoom: 9, cx: 0.5, cy: 0.5 }).zoom).toBe(4)
    expect(clampCrop(800, 600, { zoom: 0.2, cx: 0.5, cy: 0.5 }).zoom).toBe(1)
  })
})

describe('outputSize', () => {
  it('sans agrandir, max 1024', () => {
    expect(outputSize(300)).toBe(300)
    expect(outputSize(1500)).toBe(1024)
  })
})

describe('slugFileName', () => {
  it('slugifie', () => {
    expect(slugFileName('Teddy Riner')).toBe('teddy-riner.jpg')
    expect(slugFileName('Mimie Mathy')).toBe('mimie-mathy.jpg')
    expect(slugFileName('Éric  Cantona!')).toBe('eric-cantona.jpg')
    expect(slugFileName('')).toBe('photo.jpg')
  })
})

describe('googleImagesUrl', () => {
  it('encode la requête', () => {
    expect(googleImagesUrl('Mimie Mathy')).toBe('https://www.google.com/search?tbm=isch&q=Mimie%20Mathy')
  })
})

describe('pickImageFile', () => {
  it('premier image/* de files', () => {
    const txt = new File(['x'], 'a.txt', { type: 'text/plain' })
    const p = png()
    expect(pickImageFile({ files: [txt, p] })).toBe(p)
  })
  it('items seuls', () => {
    const f = new File([new Uint8Array([1])], 'b.jpg', { type: 'image/jpeg' })
    expect(pickImageFile({ items: [{ kind: 'file', type: 'image/jpeg', getAsFile: () => f }] })).toBe(f)
  })
  it('items texte seulement', () => {
    expect(pickImageFile({ items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }] })).toBeNull()
  })
  it('null', () => {
    expect(pickImageFile(null)).toBeNull()
  })
})
