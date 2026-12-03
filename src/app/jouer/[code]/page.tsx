import { Suspense } from 'react'
import { Play } from './play'

async function CodeGate({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <Play code={decodeURIComponent(code).trim().toUpperCase()} />
}

export default function JouerCodePage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-[#1F2F3A] text-white">Chargement…</main>}>
      <CodeGate params={params} />
    </Suspense>
  )
}
