import { describe, expect, it, vi } from 'vitest'
import {
  REMOTE_IMAGE_FALLBACK,
  checkRemoteUrl,
  fetchRemoteImage,
  isPrivateAddress,
  sniffImageType,
  type RemoteImageDeps,
} from '@/server/remote-image'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0))
const riff = (tag: string) => new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii(tag)])

describe('sniffImageType', () => {
  it('reconnaît les formats', () => {
    expect(sniffImageType(JPEG)).toBe('image/jpeg')
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(riff('WEBP'))).toBe('image/webp')
    expect(sniffImageType(new Uint8Array(ascii('GIF89a')))).toBe('image/gif')
    expect(sniffImageType(new Uint8Array(ascii('GIF87a')))).toBe('image/gif')
  })
  it('refuse le reste', () => {
    expect(sniffImageType(new Uint8Array(ascii('<!DOCTYPE html>')))).toBeNull()
    expect(sniffImageType(riff('WAVE'))).toBeNull()
    expect(sniffImageType(new Uint8Array())).toBeNull()
  })
})

describe('isPrivateAddress', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.67', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '192.0.0.8', '198.18.0.1', '198.19.255.255', '192.0.2.5', '198.51.100.7', '203.0.113.9', '::', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', 'pas-une-ip'])(
    '%s est privée',
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  )
  it.each(['8.8.8.8', '198.20.0.1', '192.0.1.1', '172.32.0.1', '2a00:1450:4007::1', '::ffff:8.8.8.8', '::ffff:808:808'])('%s est publique', (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  )
})

describe('checkRemoteUrl', () => {
  it('accepte une URL publique', () => {
    expect(checkRemoteUrl('https://upload.wikimedia.org/a.jpg').ok).toBe(true)
  })
  it.each(['ftp://x/a.jpg', 'file:///etc/passwd', 'http://localhost/a.jpg', 'http://127.0.0.1/a.jpg', 'http://[::1]/a.jpg', 'http://[::ffff:127.0.0.1]/a.jpg', 'http://[::ffff:a9fe:a9fe]/x', 'http://user:pw@example.com/a.jpg', 'http://printer.local/a.jpg', 'http://a.internal/x', 'pas une url'])(
    'refuse %s',
    (u) => expect(checkRemoteUrl(u).ok).toBe(false),
  )
})

const res = (body: BodyInit | null, init: ResponseInit = {}) => new Response(body, init)
const mk = (responses: Array<() => Response | Promise<Response>>, addrs: string[] = ['93.184.216.34']) => {
  let i = 0
  const fetchMock = vi.fn(async () => responses[i++]())
  const deps: RemoteImageDeps = { fetch: fetchMock as unknown as typeof fetch, lookup: async () => addrs }
  return { fetchMock, deps }
}
const redirect = (loc: string) => () => res(null, { status: 302, headers: { Location: loc } })

describe('fetchRemoteImage', () => {
  it('succès', async () => {
    const { deps } = mk([() => res(JPEG, { status: 200 })])
    const r = await fetchRemoteImage('https://example.com/a.jpg', deps)
    expect(r).toMatchObject({ ok: true, type: 'image/jpeg' })
  })
  it('page HTML déguisée', async () => {
    const { deps } = mk([() => res('<!DOCTYPE html><p>x</p>', { status: 200, headers: { 'Content-Type': 'image/jpeg' } })])
    expect(await fetchRemoteImage('https://example.com/a.jpg', deps)).toEqual({ ok: false, error: REMOTE_IMAGE_FALLBACK })
  })
  it('nom résolu en privé', async () => {
    const { deps, fetchMock } = mk([() => res(JPEG)], ['127.0.0.1'])
    expect((await fetchRemoteImage('https://example.com/a.jpg', deps)).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('une seule adresse privée suffit à refuser', async () => {
    const { deps, fetchMock } = mk([() => res(JPEG)], ['93.184.216.34', '10.0.0.1'])
    expect((await fetchRemoteImage('https://example.com/a.jpg', deps)).ok).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('redirection vers une adresse privée', async () => {
    const { deps, fetchMock } = mk([redirect('http://169.254.169.254/latest')])
    expect((await fetchRemoteImage('https://example.com/a.jpg', deps)).ok).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('redirection relative', async () => {
    const { deps, fetchMock } = mk([redirect('/img.png'), () => res(PNG)])
    const r = await fetchRemoteImage('https://example.com/a', deps)
    expect(r).toMatchObject({ ok: true, type: 'image/png' })
    expect((fetchMock.mock.calls[1] as unknown as [string])[0]).toBe('https://example.com/img.png')
  })
  it('exactement 3 redirections réussissent', async () => {
    const { deps, fetchMock } = mk([redirect('/a'), redirect('/b'), redirect('/c'), () => res(PNG)])
    expect(await fetchRemoteImage('https://example.com/a', deps)).toMatchObject({ ok: true, type: 'image/png' })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
  it('la résolution DNS est refaite à chaque saut, selon l hôte', async () => {
    const fetchMock = vi.fn(async () => redirect('https://evil.example/x')())
    const deps: RemoteImageDeps = {
      fetch: fetchMock as unknown as typeof fetch,
      lookup: async (h) => (h === 'evil.example' ? ['10.0.0.1'] : ['93.184.216.34']),
    }
    expect((await fetchRemoteImage('https://example.com/a', deps)).ok).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('trop de redirections', async () => {
    const { deps } = mk([1, 2, 3, 4].map(() => redirect('/n')))
    expect(await fetchRemoteImage('https://example.com/a', deps)).toEqual({ ok: false, error: REMOTE_IMAGE_FALLBACK })
  })
  it('trop lourd, annoncé', async () => {
    const { deps } = mk([() => res(JPEG, { status: 200, headers: { 'Content-Length': '5000000' } })])
    const r = await fetchRemoteImage('https://example.com/a.jpg', deps)
    expect(r.ok === false && r.error).toContain('4 Mo')
  })
  it('trop lourd, sans en-tête', async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1)
    big.set(JPEG)
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(big.subarray(0, 1000000))
        c.enqueue(big.subarray(1000000))
        c.close()
      },
    })
    const { deps } = mk([() => res(stream, { status: 200 })])
    const r = await fetchRemoteImage('https://example.com/a.jpg', deps)
    expect(r.ok === false && r.error).toContain('4 Mo')
  })
  it('erreur réseau', async () => {
    const { deps } = mk([() => Promise.reject(new Error('boom'))])
    expect(await fetchRemoteImage('https://example.com/a.jpg', deps)).toEqual({ ok: false, error: REMOTE_IMAGE_FALLBACK })
  })
})
