/** URL publique d'un média du bucket Supabase `media` (clés opaques `<uuid>.<ext>`). */
export function mediaUrl(path: string): string {
  const key = path.split('/').map(encodeURIComponent).join('/')
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${key}`
}
