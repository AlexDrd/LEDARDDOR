import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { AVATAR_COOKIE, PSEUDO_COOKIE, readAvatar, readPseudo } from '@/lib/pseudo-cookie'
import { Play } from './play'

type Params = Promise<{ code: string }>
type Search = Promise<{ joueur?: string | string[]; pseudo?: string | string[] }>

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

async function CodeGate({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { code } = await params
  const q = await searchParams
  // Simulateur de l'animateur : ?joueur=N isole le jeton, ?pseudo= fait entrer le joueur tout seul.
  const seat = first(q.joueur)?.match(/^\d{1,2}$/)?.[0]
  const pseudo = seat ? first(q.pseudo)?.trim().slice(0, 20) || undefined : undefined
  const jar = seat ? undefined : await cookies()
  const known = readPseudo(jar?.get(PSEUDO_COOKIE)?.value)
  return <Play code={decodeURIComponent(code).trim().toUpperCase()} seat={seat} pseudo={pseudo ?? known} avatar={readAvatar(jar?.get(AVATAR_COOKIE)?.value)} />
}

export default function JouerCodePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-velvet text-cream">Chargement…</main>}>
      <CodeGate params={params} searchParams={searchParams} />
    </Suspense>
  )
}
