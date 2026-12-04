import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { REMOTE_IMAGE_FALLBACK, REMOTE_IMAGE_TOO_LARGE } from '@/lib/image-messages'
import { MAX_UPLOAD_BYTES } from '@/server/media'
import { WIKIMEDIA_USER_AGENT } from '@/server/wikimedia'

export { REMOTE_IMAGE_FALLBACK }

export type SniffedType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b)
const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0))

/** Type d'image déduit des premiers octets (jamais des en-têtes). */
export function sniffImageType(bytes: Uint8Array): SniffedType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp'
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif'
  return null
}

function isPrivateV4(ip: string): boolean {
  const [a, b, c] = ip.split('.').map(Number)
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  )
}

/** Développe une IPv6 valide en 8 groupes de 16 bits (null si non analysable). */
function expandV6(ip: string): number[] | null {
  let s = ip.split('%')[0].toLowerCase()
  const dotted = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/)
  if (dotted) {
    const o = dotted[2].split('.').map(Number)
    s = `${dotted[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`
  }
  const halves = s.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const missing = 8 - head.length - tail.length
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail].map((g) => parseInt(g, 16))
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null
}

export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip)
  if (kind === 4) return isPrivateV4(ip)
  if (kind !== 6) return true
  const g = expandV6(ip)
  if (!g) return true
  if (g.every((x) => x === 0)) return true // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true // ::1
  if ((g[0] & 0xfe00) === 0xfc00) return true // fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true // fe80::/10
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) {
    return isPrivateV4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`)
  }
  return false
}

export function checkRemoteUrl(raw: string): { ok: true; url: URL } | { ok: false } {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false }
  if (url.username || url.password) return { ok: false }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
  if (!host) return { ok: false }
  if (host === 'localhost' || ['.localhost', '.local', '.internal'].some((s) => host.endsWith(s))) return { ok: false }
  if (isIP(host) && isPrivateAddress(host)) return { ok: false }
  return { ok: true, url }
}

export type RemoteImageDeps = { fetch: typeof fetch; lookup: (host: string) => Promise<string[]> }

const defaultDeps: RemoteImageDeps = {
  fetch: (...args) => fetch(...args),
  lookup: async (host) => (await dnsLookup(host, { all: true })).map((r) => r.address),
}

const MAX_REDIRECTS = 3
const TIMEOUT_MS = 8000
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

type Result = { ok: true; bytes: Uint8Array; type: SniffedType } | { ok: false; error: string }
const fail = (error = REMOTE_IMAGE_FALLBACK): Result => ({ ok: false, error })

async function readCapped(res: Response): Promise<Uint8Array | null> {
  if (!res.body) return null
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_UPLOAD_BYTES) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.length
  }
  return out
}

export async function fetchRemoteImage(raw: string, deps: RemoteImageDeps = defaultDeps): Promise<Result> {
  try {
    let current = raw
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const checked = checkRemoteUrl(current)
      if (!checked.ok) return fail()
      const { url } = checked
      const host = url.hostname.replace(/^\[|\]$/g, '')
      if (!isIP(host)) {
        const addrs = await deps.lookup(host)
        if (addrs.length === 0 || addrs.some(isPrivateAddress)) return fail()
      }
      const res = await deps.fetch(url.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'image/*' },
      })
      const location = res.headers.get('Location')
      if (REDIRECT_STATUSES.has(res.status) && location) {
        current = new URL(location, url).toString()
        continue
      }
      if (res.status < 200 || res.status > 299) return fail()
      const length = Number(res.headers.get('Content-Length'))
      if (Number.isFinite(length) && length > MAX_UPLOAD_BYTES) return fail(REMOTE_IMAGE_TOO_LARGE)
      const bytes = await readCapped(res)
      if (!bytes) return res.body ? fail(REMOTE_IMAGE_TOO_LARGE) : fail()
      const type = sniffImageType(bytes)
      return type ? { ok: true, bytes, type } : fail()
    }
    return fail()
  } catch {
    return fail()
  }
}
