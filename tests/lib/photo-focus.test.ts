import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { FramedPhoto } from '@/formats/shared/FramedPhoto'
import { describe, expect, it } from 'vitest'
import { focusFromPoint, focusStyle, photoFocusSchema } from '@/lib/photo-focus'

describe('cadrage d’une photo', () => {
  it('sans cadrage : photo entière sur son double flouté ; cadrée : elle remplit la case', () => {
    const html = (focus: Parameters<typeof FramedPhoto>[0]['focus']) => renderToStaticMarkup(createElement(FramedPhoto, { src: 'x.jpg', alt: 'Zoé', focus }))
    expect(html(null)).toMatch(/alt="Zoé"[^>]*object-contain/)
    expect(html({ x: 70, y: 25, zoom: 2 })).toMatch(/alt="Zoé"[^>]*object-cover/)
  })
  it('avec cadrage : le point choisi reste en place et le zoom se fait autour de lui', () => {
    expect(focusStyle({ x: 70, y: 25, zoom: 2 })).toEqual({ objectPosition: '70% 25%', transform: 'scale(2)', transformOrigin: '70% 25%' })
    expect(focusStyle({ x: 40, y: 10, zoom: 1 })).toEqual({ objectPosition: '40% 10%' })
  })
  it('clic sur la photo entière : position en pourcentage, bornée', () => {
    const box = { left: 100, top: 50, width: 200, height: 400 }
    expect(focusFromPoint(box, 150, 150)).toEqual({ x: 25, y: 25 })
    expect(focusFromPoint(box, 0, 999)).toEqual({ x: 0, y: 100 })
  })
  it('schéma : x et y de 0 à 100, zoom de 1 à 4', () => {
    expect(photoFocusSchema.safeParse({ x: 50, y: 20, zoom: 1.5 }).success).toBe(true)
    expect(photoFocusSchema.safeParse({ x: 120, y: 20, zoom: 1 }).success).toBe(false)
    expect(photoFocusSchema.safeParse({ x: 50, y: 20, zoom: 5 }).success).toBe(false)
  })
})
