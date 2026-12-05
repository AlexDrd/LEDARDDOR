import { connection } from 'next/server'
import { Suspense } from 'react'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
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
    <Stage className="flex min-h-dvh flex-col items-center gap-8 px-[6%] py-10">
      <Brand size="md" tagline="Préparation de la cérémonie" />
      <Suspense fallback={<p>Chargement…</p>}>
        <QuizChoice />
      </Suspense>
    </Stage>
  )
}
