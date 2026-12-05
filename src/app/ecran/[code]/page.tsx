import { Suspense } from 'react'
import { Screen } from './screen'

async function CodeGate({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <Screen code={decodeURIComponent(code).trim().toUpperCase()} />
}

export default function EcranCodePage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-velvet text-5xl text-cream">Chargement…</main>}>
      <CodeGate params={params} />
    </Suspense>
  )
}
