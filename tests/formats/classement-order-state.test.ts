import { describe, expect, it } from 'vitest'
import { displayedOrder, dropIndex, moveItem, moveTo, nextSend, orderSettled, type PendingOrder } from '@/formats/classement/order-state'

const ids = ['a', 'b', 'c', 'd']

describe('moveItem', () => {
  it('descend un élément', () => expect(moveItem(ids, 1, 1)).toEqual(['a', 'c', 'b', 'd']))
  it('monte un élément', () => expect(moveItem(ids, 2, -1)).toEqual(['a', 'c', 'b', 'd']))
  it('ne bouge pas aux bornes', () => {
    expect(moveItem(ids, 0, -1)).toEqual(ids)
    expect(moveItem(ids, 3, 1)).toEqual(ids)
  })
  it('indice hors bornes : ordre inchangé', () => {
    expect(moveItem(ids, -1, 1)).toEqual(ids)
    expect(moveItem(ids, 9, -1)).toEqual(ids)
  })
  it('ne modifie pas l’entrée', () => {
    moveItem(ids, 0, 1)
    expect(ids).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('displayedOrder', () => {
  it('sans réponse ni ordre local : ordre mélangé', () => expect(displayedOrder(ids, null, null)).toEqual(ids))
  it('réponse d’équipe valide', () => expect(displayedOrder(ids, 'd,c,b,a', null)).toEqual(['d', 'c', 'b', 'a']))
  it('réponse invalide ou périmée : ordre mélangé', () => {
    expect(displayedOrder(ids, 'a,b,c', null)).toEqual(ids)
    expect(displayedOrder(ids, 'a,b,c,c', null)).toEqual(ids)
    expect(displayedOrder(ids, 'a,b,c,x', null)).toEqual(ids)
    expect(displayedOrder(ids, '', null)).toEqual(ids)
  })
  it('l’ordre local est prioritaire', () => expect(displayedOrder(ids, 'd,c,b,a', ['b', 'a', 'c', 'd'])).toEqual(['b', 'a', 'c', 'd']))
  it('ordre local invalide : retombe sur l’équipe', () => expect(displayedOrder(ids, 'd,c,b,a', ['b', 'a'])).toEqual(['d', 'c', 'b', 'a']))
})

describe('orderSettled', () => {
  const p = (o: Partial<PendingOrder> = {}): PendingOrder => ({ text: 'b,a,c,d', resolved: true, base: 'a,b,c,d', ...o })
  it('pendant l’envoi : faux', () => expect(orderSettled(p({ resolved: false }), 'b,a,c,d')).toBe(false))
  it('envoi résolu, instantané inchangé : faux', () => expect(orderSettled(p(), 'a,b,c,d')).toBe(false))
  it('envoi résolu et instantané qui confirme : vrai', () => expect(orderSettled(p(), 'b,a,c,d')).toBe(true))
  it('envoi résolu et un coéquipier a changé l’ordre : vrai', () => expect(orderSettled(p(), 'd,c,b,a')).toBe(true))
  it('base nulle (première réponse), toujours sans réponse : faux', () => expect(orderSettled(p({ base: null }), null)).toBe(false))
})

describe('nextSend (un seul envoi en vol)', () => {
  it('rien pendant un envoi en vol', () => expect(nextSend(true, 'b,a', 'a,b')).toBeNull())
  it('rien sans ordre en attente', () => expect(nextSend(false, null, 'a,b')).toBeNull())
  it('rien si l’ordre en attente est celui qui vient d’être envoyé', () => expect(nextSend(false, 'a,b', 'a,b')).toBeNull())
  it('envoie l’ordre en attente différent', () => expect(nextSend(false, 'b,a', 'a,b')).toBe('b,a'))
  it('premier envoi', () => expect(nextSend(false, 'b,a', null)).toBe('b,a'))
  it('rien si l’ordre en attente est déjà la réponse confirmée de l’équipe', () => {
    expect(nextSend(false, 'a,b', null, 'a,b')).toBeNull()
    expect(nextSend(false, 'a,b', 'b,a', 'a,b')).toBeNull()
  })
  it('envoie si la réponse d’équipe n’est pas confirmée (envoi en attente de l’instantané)', () => {
    expect(nextSend(false, 'a,b', 'b,a', null)).toBe('a,b')
    expect(nextSend(false, 'b,a', null, 'a,b')).toBe('b,a')
  })
})

describe('moveTo (glisser-déposer)', () => {
  it('descend un élément de plusieurs rangs', () => expect(moveTo(ids, 0, 2)).toEqual(['b', 'c', 'a', 'd']))
  it('monte un élément de plusieurs rangs', () => expect(moveTo(ids, 3, 0)).toEqual(['d', 'a', 'b', 'c']))
  it('même rang : ordre inchangé', () => expect(moveTo(ids, 1, 1)).toEqual(ids))
  it('indices hors bornes : ordre inchangé', () => {
    expect(moveTo(ids, -1, 2)).toEqual(ids)
    expect(moveTo(ids, 1, 9)).toEqual(ids)
  })
  it('ne modifie pas l’entrée', () => {
    moveTo(ids, 0, 3)
    expect(ids).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('dropIndex (rang visé par le doigt)', () => {
  // Milieux des lignes, de haut en bas.
  const centers = [20, 60, 100, 140]
  it('reste en place tant que le doigt ne dépasse pas le milieu d’une voisine', () => {
    expect(dropIndex(centers, 1, 70)).toBe(1)
    expect(dropIndex(centers, 1, 45)).toBe(1)
  })
  it('passe sous la voisine du dessous quand le doigt dépasse son milieu', () => expect(dropIndex(centers, 1, 101)).toBe(2))
  it('passe au-dessus de la voisine du dessus quand le doigt remonte sous son milieu', () => expect(dropIndex(centers, 2, 50)).toBe(1))
  it('tout en haut et tout en bas', () => {
    expect(dropIndex(centers, 2, -50)).toBe(0)
    expect(dropIndex(centers, 0, 999)).toBe(3)
  })
})
