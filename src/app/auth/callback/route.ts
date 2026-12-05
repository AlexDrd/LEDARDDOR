import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { NEXT_COOKIE, safeNext } from '@/lib/safe-next'
import { getSessionClient, hasPassword } from '@/server/auth'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  if (code) {
    const { data, error } = await (await getSessionClient()).auth.exchangeCodeForSession(code)
    if (!error) {
      const jar = await cookies()
      const next = safeNext(jar.get(NEXT_COOKIE)?.value)
      jar.delete(NEXT_COOKIE)
      // Première connexion par lien : on choisit tout de suite un mot de passe, puis on continue.
      const dest = hasPassword(data.user) ? next : `/atelier/mot-de-passe?suite=${encodeURIComponent(next)}`
      return NextResponse.redirect(new URL(dest, url.origin))
    }
  }
  return NextResponse.redirect(new URL('/connexion?erreur=1', url.origin))
}
