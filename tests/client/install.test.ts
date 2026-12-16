import { describe, expect, it, vi } from 'vitest'
import { createInstallStore } from '@/client/install'

const fakeEvent = (outcome: 'accepted' | 'dismissed') => ({
  preventDefault: vi.fn(),
  prompt: vi.fn(() => Promise.resolve()),
  userChoice: Promise.resolve({ outcome }),
})

describe('createInstallStore (bouton « Installer l’appli »)', () => {
  it('rien à proposer tant que Chrome n’a pas signalé l’installation possible', () => {
    expect(createInstallStore().available()).toBe(false)
  })
  it('garde la proposition de Chrome et prévient l’affichage', () => {
    const store = createInstallStore()
    const seen = vi.fn()
    store.subscribe(seen)
    const e = fakeEvent('accepted')
    store.capture(e)
    expect(e.preventDefault).toHaveBeenCalled()
    expect(store.available()).toBe(true)
    expect(seen).toHaveBeenCalled()
  })
  it('installation acceptée : la fenêtre s’ouvre puis le bouton disparaît', async () => {
    const store = createInstallStore()
    const e = fakeEvent('accepted')
    store.capture(e)
    await expect(store.prompt()).resolves.toBe('accepted')
    expect(e.prompt).toHaveBeenCalled()
    expect(store.available()).toBe(false)
  })
  it('installation refusée : la proposition est consommée (Chrome en refera une)', async () => {
    const store = createInstallStore()
    store.capture(fakeEvent('dismissed'))
    await expect(store.prompt()).resolves.toBe('dismissed')
    expect(store.available()).toBe(false)
  })
  it('sans proposition : rien ne s’ouvre', async () => {
    await expect(createInstallStore().prompt()).resolves.toBe('unavailable')
  })
})
