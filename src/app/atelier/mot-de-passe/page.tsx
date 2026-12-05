import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { PasswordForm } from './password-form'

async function Form() {
  await connection() // dépend de la session, jamais prérendu
  const { email } = await requireHost()
  return <PasswordForm email={email} />
}

export default function MotDePassePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 bg-[#1F2F3A] p-6 pt-12 text-white">
      <h1 className="text-3xl font-bold text-[#B8864B]">Mot de passe animateur</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <Form />
      </Suspense>
    </main>
  )
}
