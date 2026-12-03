import { mediaUrl, resizeImage } from '@/client/media'
import { REMOTE_IMAGE_FALLBACK } from '@/lib/image-messages'
import type { ImageCandidate } from '@/server/wikimedia'

/** zoom 1 = plus grand carré possible ; cx/cy = centre du carré en fraction de la largeur/hauteur. */
export type Crop = { zoom: number; cx: number; cy: number }

export const MAX_ZOOM = 4

export function clampCrop(w: number, h: number, crop: Crop): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom))
  const size = Math.min(w, h) / zoom
  const halfX = size / 2 / w
  const halfY = size / 2 / h
  return {
    zoom,
    cx: Math.min(1 - halfX, Math.max(halfX, crop.cx)),
    cy: Math.min(1 - halfY, Math.max(halfY, crop.cy)),
  }
}

/** Carré de recadrage en pixels source. */
export function cropRect(w: number, h: number, crop: Crop): { x: number; y: number; size: number } {
  const c = clampCrop(w, h, crop)
  const size = Math.min(w, h) / c.zoom
  const x = Math.min(w - size, Math.max(0, c.cx * w - size / 2))
  const y = Math.min(h - size, Math.max(0, c.cy * h - size / 2))
  return { x, y, size }
}

export function outputSize(size: number): number {
  return Math.round(Math.min(1024, size))
}

export function slugFileName(fullName: string): string {
  const slug = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'photo'}.jpg`
}

export function googleImagesUrl(q: string): string {
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`
}

type PickSource = {
  files?: ArrayLike<File> | null
  items?: ArrayLike<{ kind: string; type: string; getAsFile(): File | null }> | null
}

export function pickImageFile(dt: PickSource | null): File | null {
  if (!dt) return null
  if (dt.files) {
    for (let i = 0; i < dt.files.length; i++) {
      if (dt.files[i].type.startsWith('image/')) return dt.files[i]
    }
  }
  if (dt.items) {
    for (let i = 0; i < dt.items.length; i++) {
      const it = dt.items[i]
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile()
        if (f) return f
      }
    }
  }
  return null
}

// --- Navigateur uniquement ---

export async function renderCrop(source: Blob, crop: Crop): Promise<Blob> {
  const bitmap = await createImageBitmap(source)
  const { x, y, size } = cropRect(bitmap.width, bitmap.height, crop)
  const out = outputSize(size)
  const canvas = document.createElement('canvas')
  canvas.width = out
  canvas.height = out
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.drawImage(bitmap, x, y, size, size, 0, 0, out, out)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.85))
}

export async function uploadImage(blob: Blob, name: string): Promise<string> {
  const resized = await resizeImage(blob)
  const form = new FormData()
  form.set('file', resized, name)
  const res = await fetch('/api/host/media', { method: 'POST', body: form })
  const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
  if (!res.ok || !body.path) throw new Error(body.error ?? 'Envoi impossible.')
  return body.path
}

export async function fetchViaServer(url: string): Promise<Blob> {
  const res = await fetch('/api/host/images/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? REMOTE_IMAGE_FALLBACK)
  }
  return res.blob()
}

export async function searchImages(q: string): Promise<ImageCandidate[]> {
  const res = await fetch(`/api/host/images/search?q=${encodeURIComponent(q)}`)
  const body = (await res.json().catch(() => ({}))) as { results?: ImageCandidate[]; error?: string }
  if (!res.ok) throw new Error(body.error ?? 'Recherche impossible.')
  return body.results ?? []
}

export async function downloadFromMedia(path: string, fileName: string): Promise<void> {
  const res = await fetch(mediaUrl(path))
  if (!res.ok) throw new Error('Téléchargement impossible.')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
