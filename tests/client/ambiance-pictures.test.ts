import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Images demandées ; chacune réussit ou rate selon `imageOk`. */
let asked: string[] = []
let imageOk: (nth: number) => boolean = () => true
let listOk: (nth: number) => boolean = () => true
let lists = 0

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 200
  naturalHeight = 100
  set src(url: string) {
    asked.push(url)
    const ok = imageOk(asked.length)
    setTimeout(() => (ok ? this.onload : this.onerror)?.(), 50)
  }
  decode() { return Promise.resolve() }
}

const load = async () => import('@/client/ambiance')

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  asked = []
  lists = 0
  imageOk = () => true
  listOk = () => true
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('fetch', async () => {
    lists++
    return listOk(lists) ? new Response(JSON.stringify({ dilemme: 7 })) : new Response('', { status: 500 })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('images de l’organisateur sur les téléphones', () => {
  it('tant qu’elle charge, on ne sait pas encore : ni l’image ni celle de secours', async () => {
    const { pictureState, preloadAmbiance } = await load()
    expect(pictureState('dilemme')).toBeUndefined()
    const done = preloadAmbiance(['dilemme', 'coupable'])
    await vi.advanceTimersByTimeAsync(10)
    expect(pictureState('dilemme')).toBeUndefined()
    expect(pictureState('coupable')).toBeNull() // jamais choisie : celle de secours, tout de suite
    await vi.runAllTimersAsync()
    await done
    expect(pictureState('dilemme')).toMatch(/ambiance\/dilemme\?v=7$/)
  })

  it('un raté (liste ou image) est retenté', async () => {
    listOk = (n) => n > 1
    imageOk = (n) => n > 2
    const { pictureState, preloadAmbiance } = await load()
    const done = preloadAmbiance(['dilemme'])
    await vi.runAllTimersAsync()
    await done
    expect(pictureState('dilemme')).toMatch(/\?v=7$/)
    expect(asked).toHaveLength(3)
  })

  it('introuvable pour de bon : l’image de secours', async () => {
    imageOk = () => false
    const { pictureState, preloadAmbiance } = await load()
    const done = preloadAmbiance(['dilemme'])
    await vi.runAllTimersAsync()
    await done
    expect(pictureState('dilemme')).toBeNull()
  })

  it('liste introuvable pour de bon : l’image de secours', async () => {
    listOk = () => false
    const { pictureState, preloadAmbiance } = await load()
    const done = preloadAmbiance(['dilemme'])
    await vi.runAllTimersAsync()
    await done
    expect(pictureState('dilemme')).toBeNull()
  })

  it('déjà chargée : pas redemandée', async () => {
    const { preloadAmbiance } = await load()
    for (let i = 0; i < 2; i++) {
      const done = preloadAmbiance(['dilemme'])
      await vi.runAllTimersAsync()
      await done
    }
    expect(asked).toHaveLength(1)
  })
})
