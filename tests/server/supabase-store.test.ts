import { existsSync } from 'node:fs'
import { afterAll, describe } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { QUIZ_ID, runStoreContract } from '../store-contract'
import { SupabaseGameStore } from '@/server/supabase-store'
import type { GameRow, QuizItemRow } from '@/server/store'

if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

const gameIds: string[] = []
const quizIds = new Set<string>([QUIZ_ID])
const themeIds: string[] = []

class TrackedStore extends SupabaseGameStore {
  async createGame(input: Parameters<SupabaseGameStore['createGame']>[0]): Promise<GameRow> {
    const g = await super.createGame(input)
    gameIds.push(g.id)
    return g
  }
  async seedQuiz(quizId: string, items: QuizItemRow[]): Promise<void> {
    quizIds.add(quizId)
    await super.seedQuiz(quizId, items)
    themeIds.push(...this.seededThemeIds)
  }
}

function defineSuite(): void {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

  afterAll(async () => {
    await db.from('games').delete().in('quiz_id', [...quizIds])
    await db.from('quizzes').delete().in('id', [...quizIds])
    if (themeIds.length) await db.from('themes').delete().in('id', themeIds)
  })

  runStoreContract('SupabaseGameStore', async () => {
    // Les parties de test référencent QUIZ_ID (clé étrangère) : on s'assure qu'il existe,
    // et on supprime les parties du test précédent (les codes sont réutilisés).
    await db.from('quizzes').upsert({ id: QUIZ_ID, title: 'Quiz de test' }, { onConflict: 'id', ignoreDuplicates: true })
    await db.from('games').delete().in('id', gameIds.splice(0))
    return new TrackedStore(db)
  })
}

if (process.env.SUPABASE_TEST === '1') {
  defineSuite()
} else {
  describe.skip('SupabaseGameStore (SUPABASE_TEST !== 1)', () => {})
}
