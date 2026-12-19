/** URL publique d'un média du bucket Supabase `media` (clés opaques `<uuid>.<ext>`). */
export function mediaUrl(path: string): string {
  const key = path.split('/').map(encodeURIComponent).join('/')
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${key}`
}

/** Image animée (GIF, ou WebP marqué « animation » dans son en-tête) : le canvas n'en garderait que la première image. */
export async function isAnimated(file: Blob): Promise<boolean> {
  if (file.type === 'image/gif') return true
  if (file.type !== 'image/webp') return false
  const head = new Uint8Array(await file.slice(0, 21).arrayBuffer())
  return String.fromCharCode(...head.slice(12, 16)) === 'VP8X' && (head[20] & 2) !== 0
}

/**
 * Redimensionne une image (côté le plus long ≤ maxSide, sans agrandir) en JPEG qualité 0.85 via canvas.
 * `keepAlpha` : garde la transparence (WebP, ou PNG si le navigateur ne sait pas écrire de WebP).
 * Navigateur uniquement. Les images animées sont renvoyées telles quelles.
 */
export async function resizeImage(file: Blob, maxSide = 1600, keepAlpha = false): Promise<Blob> {
  if (await isAnimated(file)) return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  if (!keepAlpha) {
    // Fond blanc : la transparence deviendrait noire en JPEG.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), keepAlpha ? 'image/webp' : 'image/jpeg', 0.85))
}
