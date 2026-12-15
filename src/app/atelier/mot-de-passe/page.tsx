import { connection } from 'next/server'
import { Suspense } from 'react'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { safeNext } from '@/lib/safe-next'
import { requireHost } from '@/server/auth'
import { PasswordForm } from './password-form'
import { OrganizerMenu } from '@/components/OrganizerMenu'

type Params = Promise<{ suite?: string }>

async function Form({ searchParams }: { searchParams: Params }) {
  await connection() // dépend de la session, jamais prérendu
  const [{ email, hasPassword }, p] = await Promise.all([requireHost(), searchParams])
  return <PasswordForm email={email} next={safeNext(p.suite)} first={!hasPassword} />
}

export default function MotDePassePage({ searchParams }: { searchParams: Params }) {
  return (
    <Stage drapes="thin" className="flex min-h-dvh flex-col items-center gap-8 px-8 pb-10 pt-12 text-cream">
      <OrganizerMenu className="absolute left-4 top-4 z-20" />
      <Brand size="sm" tagline="Mot de passe animateur" />
      <Suspense fallback={<p>Chargement…</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </Stage>
  )
}
