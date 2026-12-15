import Link from 'next/link'
import { Suspense } from 'react'
import { OrganizerMenu } from './OrganizerMenu'

/** Cadre commun des pages de l'atelier (bleu nuit / or). */
export function AtelierShell({ title, back, children }: { title: string; back?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 bg-velvet p-6 pt-10 text-cream">
      <header className="flex flex-col gap-2">
        {back ? <Link href={back.href} className="text-sm text-cream/70 underline">← {back.label}</Link> : null}
        <div className="flex items-center gap-3">
          <OrganizerMenu />
          <h1 className="min-w-0 text-3xl font-bold text-gold">{title}</h1>
        </div>
      </header>
      <Suspense fallback={<p>Chargement…</p>}>{children}</Suspense>
    </main>
  )
}

export const btn = 'min-h-12 rounded-2xl bg-gold px-5 py-2 font-bold text-velvet disabled:opacity-50'
export const field = 'rounded-2xl bg-bordeaux px-4 py-3 text-lg text-cream'
