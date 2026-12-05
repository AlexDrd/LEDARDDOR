/** Destination après connexion : un chemin interne uniquement (pas de redirection ouverte), sinon `/animer`. */
export function safeNext(value: string | null | undefined): string {
  const fallback = '/animer'
  if (!value || value.length > 200) return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  if (/[\u0000-\u001f\u007f\s]/.test(value)) return fallback
  if (/^\/(connexion|auth)(\/|\?|$)/.test(value)) return fallback
  return value
}

/** Cookie qui garde la destination entre la demande du lien magique et son ouverture. */
export const NEXT_COOKIE = 'ldo_suite'
