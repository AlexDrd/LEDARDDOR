import Link from 'next/link'
import { Suspense } from 'react'

/** Cadre commun des pages de l'atelier (bleu nuit / or). */
export function AtelierShell({ title, back, children }: { title: string; back?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-6 bg-[#1F2F3A] p-6 pt-10 text-white">
      <header className="flex flex-col gap-2">
        {back ? <Link href={back.href} className="text-sm text-white/70 underline">← {back.label}</Link> : null}
        <h1 className="text-3xl font-bold text-[#B8864B]">{title}</h1>
      </header>
      <Suspense fallback={<p>Chargement…</p>}>{children}</Suspense>
    </main>
  )
}

export const btn = 'min-h-12 rounded-2xl bg-[#B8864B] px-5 py-2 font-bold text-[#1F2F3A] disabled:opacity-50'
export const field = 'rounded-2xl bg-[#2a3d4a] px-4 py-3 text-lg text-white'
