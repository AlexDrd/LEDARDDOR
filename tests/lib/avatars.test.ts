import { describe, expect, it } from 'vitest'
import { avatarLabel, avatarSrc, freeAvatar, isAvatar, isFree, offeredAvatars } from '@/lib/avatars'
import { avatarGroup, groupAvatars, reactionIdeas } from '@/lib/avatar-groups'
import { readAvatar } from '@/lib/pseudo-cookie'

describe('emojis des joueurs', () => {
  it('idées de réactions : seulement celles qui sont en ligne, dans l’ordre des idées', () => {
    expect(reactionIdeas(['dino', 'omegalul.gif', 'inconnu.png', 'pepe-rire.gif'])).toEqual(['pepe-rire.gif', 'omegalul.gif'])
    expect(reactionIdeas([])).toEqual([])
  })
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
  it('rangés par catégorie : par nom connu, sinon par mot, sinon dans les mèmes', () => {
    expect(['pepe-rire.gif', 'peepogiggles.gif', 'pandathanos.gif', 'dogelaugh.webp', 'cat-dead.gif', 'pikajoy.webp', 'troll-smile.gif', 'dino', 'nouveau-pepe.png', 'jamais-vu.png'].map(avatarGroup))
      .toEqual(['pepe', 'pepe', 'pandas', 'doges', 'chats', 'animes', 'memes', 'classiques', 'pepe', 'memes'])
    // Noms trompeurs.
    expect(['poggers.gif', 'poggers.webp', 'pepestangachihyper.gif', 'woman-yelling-at-cat-meme.webp'].map(avatarGroup)).toEqual(['chats', 'tetes', 'tetes', 'tetes'])
    const all = offeredAvatars(['pepe-rire.gif', 'troll-smile.gif'])
    expect(groupAvatars(all).flatMap((g) => g.avatars).sort()).toEqual([...all].sort()) // aucun oublié, aucun en double
    expect(groupAvatars(all).map((g) => g.id)).toEqual(['pepe', 'memes', 'classiques'])
  })
})
