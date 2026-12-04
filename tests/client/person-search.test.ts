import { describe, expect, it } from 'vitest'
import { mainImageUrl, matchPhoto, wrapIndex } from '@/client/person-search'

const cand = (title: string) => ({ thumbUrl: 't', url: `u-${title}`, title, width: 1, height: 1 })

describe('wrapIndex', () => {
  it('boucle dans les deux sens', () => {
    expect(wrapIndex(-1, 1, 3)).toBe(0)
    expect(wrapIndex(-1, -1, 3)).toBe(2)
    expect(wrapIndex(2, 1, 3)).toBe(0)
    expect(wrapIndex(0, -1, 3)).toBe(2)
    expect(wrapIndex(1, 1, 3)).toBe(2)
  })
  it('liste vide', () => expect(wrapIndex(0, 1, 0)).toBe(-1))
})

describe('matchPhoto', () => {
  it('ignore underscores, extension, préfixe et casse', () => {
    const list = [cand('Autre photo'), cand('Fabien Barthez 2008')]
    expect(matchPhoto(list, 'Fabien_Barthez_2008.jpg')?.url).toBe('u-Fabien Barthez 2008')
    expect(matchPhoto(list, 'File:fabien barthez 2008.JPG')?.url).toBe('u-Fabien Barthez 2008')
  })
  it('titres contenant des points', () => {
    const list = [cand('J.-P. Belmondo 2008.03.15')]
    expect(matchPhoto(list, 'J.-P._Belmondo_2008.03.15.jpg')?.url).toBe('u-J.-P. Belmondo 2008.03.15')
  })
  it('null sans correspondance', () => expect(matchPhoto([cand('A')], 'B.jpg')).toBeNull())
})

describe('mainImageUrl', () => {
  it('encode le nom de fichier', () => {
    expect(mainImageUrl('Zinédine Zidane (2006).jpg')).toBe(
      'https://commons.wikimedia.org/wiki/Special:FilePath/Zin%C3%A9dine%20Zidane%20(2006).jpg?width=960')
  })
})
