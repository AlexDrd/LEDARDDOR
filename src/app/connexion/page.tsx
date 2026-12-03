import { Suspense } from 'react'
import { LoginForm } from './login-form'

async function Form({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  return <LoginForm callbackError={(await searchParams).erreur === '1'} />
}

export default function ConnexionPage({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  return (
    <Suspense>
      <Form searchParams={searchParams} />
    </Suspense>
  )
}
