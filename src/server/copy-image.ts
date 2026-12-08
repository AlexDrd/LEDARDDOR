import { fetchRemoteImage } from '@/server/remote-image'
import { validateUpload } from '@/server/media'
import { getSupabaseAdmin } from '@/server/supabase-admin'

/** Dépose des octets dans le bucket `media` et renvoie le chemin. */
export type MediaUploader = (bytes: Uint8Array, contentType: string, ext: string) => Promise<string>

const supabaseUpload: MediaUploader = async (bytes, contentType, ext) => {
  const path = `${crypto.randomUUID()}.${ext}`
  const { error } = await getSupabaseAdmin().storage.from('media').upload(path, bytes, { contentType })
  if (error) throw new Error(`upload : ${error.message}`)
  return path
}

/**
 * Copie une image distante (Wikimedia, drapeaux) dans le stockage, comme un import de l'atelier :
 * mêmes garde-fous (adresses privées refusées, 4 Mo maximum, type vérifié sur les octets).
 */
export async function copyImageToMedia(
  url: string,
  deps: { fetchImage?: typeof fetchRemoteImage; upload?: MediaUploader } = {},
): Promise<string> {
  const result = await (deps.fetchImage ?? fetchRemoteImage)(url)
  if (!result.ok) throw new Error(`Image indisponible : ${url}`)
  const check = validateUpload(result.type, result.bytes.length)
  if (!check.ok) throw new Error(check.error)
  return (deps.upload ?? supabaseUpload)(result.bytes, result.type, check.ext)
}
