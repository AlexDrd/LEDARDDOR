import { describe, expect, it } from 'vitest'
import { avatarLabel, avatarSrc, freeAvatar, isAvatar, isFree, offeredAvatars } from '@/lib/avatars'
import { readAvatar } from '@/lib/pseudo-cookie'

describe('emojis des joueurs', () => {
  it('ceux de l’organisateur d’abord, puis les classiques ; les noms bizarres sont écartés', () => {
    const ids = offeredAvatars(['doge.gif', '.emptyFolderPlaceholder', '../secret.png', 'Majuscule.png', 'chat.webp'])
    expect(ids.slice(0, 3)).toEqual(['doge.gif', 'chat.webp', 'dino'])
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('un identifiant ne peut pas mener ailleurs que dans le dossier', () => {
    expect(isAvatar('doge-bonk.gif')).toBe(true)
    expect(isAvatar('dino')).toBe(true)
    for (const x of ['https://pirate/x.gif', '../x.gif', 'a/b.gif', 'x.svg', 'pirate', 'toString', '', undefined, null, 3]) expect(isAvatar(x)).toBe(false)
    expect(readAvatar('doge-bonk.gif')).toBe('doge-bonk.gif')
    expect(readAvatar('pirate')).toBeUndefined()
    expect(avatarSrc('doge-bonk.gif')).toMatch(/\/media\/emojis\/doge-bonk\.gif$/)
    expect(avatarSrc('dino')).toBeNull()
    expect(avatarLabel('doge-bonk.gif')).toBe('doge bonk')
  })
  it('pris une fois, pris pour tous ; on ne partage que s’il n’en reste aucun', () => {
    const offered = ['a.gif', 'b.gif', 'c.gif']
    expect(isFree('a.gif', ['a.gif', 'b.gif'], offered)).toBe(false)
    expect(isFree('c.gif', ['a.gif', 'b.gif'], offered)).toBe(true)
    expect(freeAvatar(['a.gif', 'b.gif'], offered, () => 0.99)).toBe('c.gif')
    expect(isFree('a.gif', offered, offered)).toBe(true)
    expect(offered).toContain(freeAvatar(offered, offered, () => 0.5))
  })
})
