/** Vrai si l'e-mail est celui de l'animateur (insensible à la casse ; HOST_EMAIL vide = personne). */
export function isHostEmail(email: string | null | undefined, hostEmail = process.env.HOST_EMAIL): boolean {
  const allowed = (hostEmail ?? '').trim().toLowerCase()
  return allowed !== '' && (email ?? '').trim().toLowerCase() === allowed
}
