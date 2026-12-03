import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { NewGameForm } from './new-game-form'

async function QuizChoice() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const { data, error } = await getSupabaseAdmin().from('quizzes').select('id, title').order('title')
  if (error) throw new Error(`quiz : ${error.message}`)
  return <NewGameForm quizzes={(data ?? []) as { id: string; title: string }[]} />
}

export default function EcranPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-8 bg-[#1F2F3A] p-6 pt-12 text-white">
      <h1 className="text-4xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <QuizChoice />
      </Suspense>
    </main>
  )
}
