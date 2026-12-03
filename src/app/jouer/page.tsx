'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function JouerPage() {
  const router = useRouter()
  const [code, setCode] = useState('')

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c) router.push(`/jouer/${encodeURIComponent(c)}`)
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-start gap-8 bg-[#1F2F3A] p-6 pt-16 text-white">
      <h1 className="text-4xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4">
        <label htmlFor="code" className="text-lg">Code de la partie</label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={8}
          placeholder="ABCD"
          className="rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-5 py-4 text-center text-3xl font-bold uppercase tracking-widest focus:outline-none"
        />
        <button type="submit" className="rounded-2xl bg-[#B8864B] px-5 py-4 text-xl font-bold text-[#1F2F3A]">
          Rejoindre
        </button>
      </form>
    </main>
  )
}
