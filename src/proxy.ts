import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { isHostEmail } from '@/lib/host-email'

/** Rafraîchit la session Supabase et protège les pages animateur (/ecran/[code] et /jouer/** restent publics). */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const c of list) request.cookies.set(c.name, c.value)
        response = NextResponse.next({ request })
        for (const c of list) response.cookies.set(c.name, c.value, c.options)
      },
    },
  })
  const { data } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl
  const protectedPage = pathname === '/ecran' || /^\/(animer|atelier)(\/|$)/.test(pathname)
  if (protectedPage && !isHostEmail(data.user?.email)) {
    // La page demandée est retrouvée après la connexion (contrôlée par safeNext au retour).
    const target = new URL('/connexion', request.url)
    target.searchParams.set('suite', pathname + request.nextUrl.search)
    return NextResponse.redirect(target)
  }
  return response
}

export const config = {
  matcher: ['/animer/:path*', '/atelier/:path*', '/ecran', '/connexion', '/api/host/:path*'],
}
