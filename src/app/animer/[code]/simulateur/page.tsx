import { Suspense } from 'react'
import { Simulator } from './simulator'

type Params = Promise<{ code: string }>
type Search = Promise<{ n?: string | string[] }>

async function CodeGate({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { code } = await params
  const raw = (await searchParams).n
  const n = Number(Array.isArray(raw) ? raw[0] : raw)
  return <Simulator code={decodeURIComponent(code).trim().toUpperCase()} initial={Number.isInteger(n) && n >= 1 && n <= 12 ? n : 4} />
}

/** Simulateur de joueurs (réservé à l'animateur, protégé comme /animer) : plusieurs téléphones sur un seul écran. */
export default function SimulateurPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-velvet text-2xl text-cream">Chargement…</main>}>
      <CodeGate params={params} searchParams={searchParams} />
    </Suspense>
  )
}
