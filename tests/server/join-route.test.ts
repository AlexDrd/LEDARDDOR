import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster } from '@/server/broadcaster'
import { createGame, type Deps } from '@/server/game-service'
import { AVATAR_COOKIE, PSEUDO_COOKIE } from '@/lib/pseudo-cookie'

const jar = vi.hoisted(() => ({ set: vi.fn() }))
const held = vi.hoisted(() => ({ deps: null as unknown }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))
vi.mock('@/server/deps', () => ({ getDeps: () => held.deps }))
const { POST } = await import('@/app/api/games/[code]/join/route')

let code: string
const join = (body: object, to = code) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ code: to }) })

beforeEach(async () => {
  jar.set.mockClear()
  const store = new MemoryGameStore()
  const quizId = crypto.randomUUID()
  store.seedQuiz(quizId, [{ id: crypto.randomUUID(), position: 0, kind: 'title', label: 'T', question: null }])
  const d: Deps = { store, broadcaster: new RecordingBroadcaster(), listAvatars: async () => ['doge-bonk.gif'] }
  held.deps = d
  ;({ code } = await createGame(d, { quizId, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] }))
})

describe('rejoindre : pseudo gardé sur le téléphone', () => {
  it('entré dans le salon : le pseudo est retenu', async () => {
    expect((await join({ nickname: ' Tonton Gégé ', remember: true })).status).toBe(200)
    expect(jar.set).toHaveBeenCalledWith(PSEUDO_COOKIE, 'Tonton Gégé', expect.objectContaining({ httpOnly: true, path: '/' }))
  })
  it('l’emoji aussi ; déjà pris, la raison est donnée', async () => {
    await join({ nickname: 'Zoé', avatar: 'doge-bonk.gif', remember: true })
    expect(jar.set).toHaveBeenCalledWith(AVATAR_COOKIE, 'doge-bonk.gif', expect.objectContaining({ httpOnly: true, path: '/' }))
    const res = await join({ nickname: 'Max', avatar: 'doge-bonk.gif', remember: true })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toContain('pris')
  })
  it('simulateur, ou entrée refusée : rien n’est retenu', async () => {
    await join({ nickname: 'Robot', remember: false })
    expect((await join({ nickname: 'Zoé', remember: true }, 'ZZZZ')).status).toBe(404)
    expect(jar.set).not.toHaveBeenCalled()
  })
})
