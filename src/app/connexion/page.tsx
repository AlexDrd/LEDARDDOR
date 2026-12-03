'use client'

import { useState, type FormEvent } from 'react'
import { getSupabaseBrowser } from '@/client/supabase-browser'

export default function ConnexionPage() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setStatus('sending')
    const { error } = await getSupabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback`, shouldCreateUser: true },
    })
    setStatus(error ? 'error' : 'sent')
  }

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-3xl font-bold">Le Dard d&apos;Or</h1>
        <p>Connexion animateur : recevez un lien magique par e-mail.</p>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="votre@email.fr"
          className="rounded border p-2 text-black"
        />
        <button type="submit" disabled={status === 'sending'} className="rounded bg-amber-500 p-2 font-semibold text-black">
          Envoyer le lien
        </button>
        {status === 'sent' && <p>Lien envoyé. Consultez votre boîte mail.</p>}
        {status === 'error' && <p role="alert">Envoi impossible. Réessayez.</p>}
      </form>
    </main>
  )
}
