import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { NEXT_COOKIE, safeNext } from '@/lib/safe-next'
import { getSessionClient } from '@/server/auth'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  if (code) {
    const { error } = await (await getSessionClient()).auth.exchangeCodeForSession(code)
    if (!error) {
      const jar = await cookies()
      const next = safeNext(jar.get(NEXT_COOKIE)?.value)
      jar.delete(NEXT_COOKIE)
      return NextResponse.redirect(new URL(next, url.origin))
    }
  }
  return NextResponse.redirect(new URL('/connexion?erreur=1', url.origin))
}
