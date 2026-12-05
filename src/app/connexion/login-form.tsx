'use client'

import { useActionState } from 'react'
import { sendMagicLink, type LoginState } from './actions'

export function LoginForm({ callbackError, next }: { callbackError: boolean; next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: 'idle' })

  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <form action={action} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-3xl font-bold">Le Dard d&apos;Or</h1>
        <p>Connexion animateur : recevez un lien magique par e-mail.</p>
        {callbackError && <p role="alert">La connexion a échoué. Demandez un nouveau lien. Ouvrez-le dans le même navigateur que celui où vous l&apos;avez demandé.</p>}
        <input type="hidden" name="suite" value={next} />
        <input
          type="email"
          name="email"
          required
          placeholder="votre@email.fr"
          className="rounded border p-2 text-black"
        />
        <button type="submit" disabled={pending} className="rounded bg-amber-500 p-2 font-semibold text-black">
          Envoyer le lien
        </button>
        {state.status === 'sent' && <p>Lien envoyé. Consultez votre boîte mail. Ouvrez le lien dans le même navigateur que celui où vous l&apos;avez demandé.</p>}
        {state.status === 'refused' && <p role="alert">Cette adresse n&apos;est pas autorisée.</p>}
        {state.status === 'error' && <p role="alert">Envoi impossible. Réessayez.</p>}
      </form>
    </main>
  )
}
