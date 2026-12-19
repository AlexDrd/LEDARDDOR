import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REACTION_SLOTS } from '@/lib/ambiance'
import { reactionMove } from '@/lib/reaction-moves'

describe('mises en scène des réactions', () => {
  it('les douze premières sont toutes différentes, puis on reprend dans l’ordre', () => {
    const ids = REACTION_SLOTS.map((s) => reactionMove(s, true).id)
    expect(new Set(ids.slice(0, 12)).size).toBe(12)
    expect(ids[12]).toBe(ids[0])
  })
  it('emojis d’origine : la tomate s’écrase, les autres montent', () => {
    expect(['reaction-rire', 'reaction-tomate', 'reaction-bravo'].map((s) => reactionMove(s as 'reaction-rire', false).id)).toEqual(['ballon', 'tomate', 'ballon'])
  })
  it('chacune a son animation dans la feuille de style', () => {
    const css = readFileSync('src/app/globals.css', 'utf8')
    for (const s of REACTION_SLOTS) for (const own of [true, false]) expect(css).toContain(`.rx-${reactionMove(s, own).id} { `)
  })
})
