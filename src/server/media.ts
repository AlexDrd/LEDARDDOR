export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

export type UploadCheck = { ok: true; ext: string } | { ok: false; error: string }

/** Contrôle type et taille d'un fichier envoyé ; l'extension vient du type MIME (jamais du nom). */
export function validateUpload(type: string, size: number): UploadCheck {
  const ext = EXTENSIONS[type]
  if (!ext) return { ok: false, error: 'Type de fichier non accepté (JPEG, PNG, WebP ou GIF).' }
  if (size <= 0) return { ok: false, error: 'Fichier vide.' }
  if (size > MAX_UPLOAD_BYTES) return { ok: false, error: 'Fichier trop volumineux (4 Mo maximum).' }
  return { ok: true, ext }
}
