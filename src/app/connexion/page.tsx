import { Suspense } from 'react'
import { LoginForm } from './login-form'

import { safeNext } from '@/lib/safe-next'

type Params = Promise<{ erreur?: string; suite?: string }>

async function Form({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  return <LoginForm callbackError={p.erreur === '1'} next={safeNext(p.suite)} />
}

export default function ConnexionPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense>
      <Form searchParams={searchParams} />
    </Suspense>
  )
}
