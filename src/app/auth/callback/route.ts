import { NextResponse } from 'next/server'
import { getSessionClient } from '@/server/auth'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  if (code) {
    const { error } = await (await getSessionClient()).auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL('/animer', url.origin))
  }
  return NextResponse.redirect(new URL('/connexion?erreur=1', url.origin))
}
