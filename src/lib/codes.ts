import { createHash } from 'node:crypto'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

export function generateGameCode(): string {
  const limit = 256 - (256 % ALPHABET.length) // rejection sampling, sans biais
  let out = ''
  while (out.length < 4) {
    const bytes = crypto.getRandomValues(new Uint8Array(8))
    for (const b of bytes) {
      if (b < limit && out.length < 4) out += ALPHABET[b % ALPHABET.length]
    }
  }
  return out
}

export function generatePlayerToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Buffer.from(bytes).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
