'use client'

import { useActionState, useState } from 'react'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { sendMagicLink, signInWithPassword, type LoginState, type PasswordLoginState } from './actions'

const field =
  'rounded-2xl border-2 border-gold/70 bg-black/25 px-4 py-3 text-lg text-cream placeholder:text-cream/40 focus:border-gold-light focus:outline-none'
const primary = 'gold-button rounded-full px-5 py-4 text-xl font-bold uppercase tracking-[0.12em] disabled:opacity-50'

export function LoginForm({ callbackError, next }: { callbackError: boolean; next: string }) {
  const [pw, pwAction, pwPending] = useActionState<PasswordLoginState, FormData>(signInWithPassword, { status: 'idle' })
  const [link, linkAction, linkPending] = useActionState<LoginState, FormData>(sendMagicLink, { status: 'idle' })
  const [showLink, setShowLink] = useState(callbackError)

  return (
    <Stage drapes="thin" className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-8 px-8 py-10 text-cream">
      <Brand size="sm" tagline="Entrée des artistes" />
      <form action={pwAction} className="flex w-full max-w-sm flex-col gap-4">
        <input type="hidden" name="suite" value={next} />
        <input type="email" name="email" required autoComplete="username" placeholder="votre@email.fr" className={field} />
        <input type="password" name="password" required autoComplete="current-password" placeholder="Mot de passe" className={field} />
        <button type="submit" disabled={pwPending} className={primary}>Se connecter</button>
        {pw.status === 'invalid' && <p role="alert" className="text-red-300">Identifiant ou mot de passe incorrect.</p>}
        {pw.status === 'error' && <p role="alert" className="text-red-300">Connexion impossible. Réessayez.</p>}
      </form>

      {showLink ? (
        <form action={linkAction} className="flex w-full max-w-sm flex-col gap-3 border-t border-gold/30 pt-6">
          <p className="text-cream/80">Pas encore de mot de passe, ou oublié ? Recevez un lien de connexion, puis définissez votre mot de passe depuis « Animer ».</p>
          {callbackError && <p role="alert" className="text-red-300">La connexion par lien a échoué. Demandez un nouveau lien et ouvrez-le dans le même navigateur.</p>}
          <input type="hidden" name="suite" value={next} />
          <input type="email" name="email" required autoComplete="username" placeholder="votre@email.fr" className={field} />
          <button type="submit" disabled={linkPending} className="rounded-2xl border-2 border-gold px-5 py-3 text-lg font-bold disabled:opacity-50">
            Envoyer le lien
          </button>
          {link.status === 'sent' && <p>Lien envoyé. Ouvrez-le dans le même navigateur que celui où vous l&apos;avez demandé.</p>}
          {link.status === 'refused' && <p role="alert" className="text-red-300">Cette adresse n&apos;est pas autorisée.</p>}
          {link.status === 'error' && <p role="alert" className="text-red-300">Envoi impossible. Réessayez.</p>}
        </form>
      ) : (
        <button type="button" onClick={() => setShowLink(true)} className="text-cream/70 underline underline-offset-4">
          Première connexion ou mot de passe oublié ?
        </button>
      )}
    </Stage>
  )
}
