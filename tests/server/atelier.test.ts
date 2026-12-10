import { existsSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import {
  QuestionInvalidError, countGamesByQuiz, countQuestionsByTheme, createQuiz, createTheme, deleteQuestion, deleteQuiz, deleteTheme, getQuizItemInputs, saveQuestion, setQuizItems,
} from '@/server/atelier'

if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

const content = {
  personA: { first: 'Lionel', last: 'Messi' },
  personB: { first: 'Vladimir', last: 'Putin' },
  swappedNames: ['Lionel PUTIN', 'Vladimir MESSI'],
  swapImages: ['x.jpg'],
  originalImages: ['a.jpg', 'b.jpg'],
}

function defineSuite(): void {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
  let themeId = ''
  let quizId = ''

  afterAll(async () => {
    if (quizId) await db.from('quizzes').delete().eq('id', quizId)
    if (themeId) await db.from('themes').delete().eq('id', themeId)
  })

  it('cycle complet thème → question → quiz → éléments → suppression', async () => {
    themeId = (await createTheme(db, '  Thème atelier test ')).id
    const { data: th } = await db.from('themes').select('name').eq('id', themeId).single()
    expect(th?.name).toBe('Thème atelier test')

    const q1 = await saveQuestion(db, { themeId, format: 'swap-face', content, points: 2 })
    const q2 = await saveQuestion(db, { themeId, format: 'swap-face', content, points: 1 })
    const { data: row } = await db.from('questions').select('points, format').eq('id', q1.id).single()
    expect(row).toEqual({ points: 2, format: 'swap-face' })

    const upd = await saveQuestion(db, { id: q1.id, themeId, format: 'swap-face', content, points: 3 })
    expect(upd.id).toBe(q1.id)
    expect((await db.from('questions').select('points').eq('id', q1.id).single()).data?.points).toBe(3)

    const { originalImages: _o, ...bad } = content
    void _o
    const err = await saveQuestion(db, { themeId, format: 'swap-face', content: bad, points: 1 }).catch((e) => e)
    expect(err).toBeInstanceOf(QuestionInvalidError)
    expect((err as QuestionInvalidError).errors.join(' ')).toContain('originalImages')

    quizId = (await createQuiz(db, 'Quiz atelier test')).id
    await setQuizItems(db, quizId, [
      { kind: 'title', label: 'Bienvenue' },
      { kind: 'question', questionId: q1.id },
      { kind: 'scores', label: 'Scores' },
    ])
    const { data: items } = await db.from('quiz_items').select('position, kind, question_id').eq('quiz_id', quizId).order('position')
    expect(items?.map((i) => [i.position, i.kind])).toEqual([[0, 'title'], [1, 'question'], [2, 'scores']])
    expect(items?.[1].question_id).toBe(q1.id)

    await setQuizItems(db, quizId, [{ kind: 'question', questionId: q2.id }])
    const after = await getQuizItemInputs(db, quizId)
    expect(after).toEqual([{ kind: 'question', questionId: q2.id, label: undefined }])

    // question inexistante : erreur, quiz intact
    const ghost = '22222222-2222-4222-8222-222222222222'
    await expect(setQuizItems(db, quizId, [{ kind: 'title', label: 'x' }, { kind: 'question', questionId: ghost }])).rejects.toThrow()
    expect(await getQuizItemInputs(db, quizId)).toEqual([{ kind: 'question', questionId: q2.id, label: undefined }])
    // mise à jour d'une question inconnue : erreur
    await expect(saveQuestion(db, { id: ghost, themeId, format: 'swap-face', content, points: 1 })).rejects.toThrow('introuvable')

    await deleteQuestion(db, q2.id)
    expect(await getQuizItemInputs(db, quizId)).toEqual([])
    expect((await db.from('questions').select('id').eq('id', q2.id)).data).toEqual([])
  })

  it('supprimer un quiz emporte ses éléments et ses parties, pas ses questions', async () => {
    const tid = (await createTheme(db, 'Thème suppression quiz test')).id
    const qid = (await createQuiz(db, 'Quiz à supprimer test')).id
    try {
      const q = await saveQuestion(db, { themeId: tid, format: 'swap-face', content, points: 1 })
      await setQuizItems(db, qid, [{ kind: 'question', questionId: q.id }])
      const code = `T${Date.now().toString(36).slice(-5).toUpperCase()}`
      const ins = await db.from('games').insert({ code, quiz_id: qid, host_channel: 'test', state: { phase: 'lobby' } })
      expect(ins.error).toBeNull()
      expect((await countGamesByQuiz(db))[qid]).toEqual({ total: 1, open: 1 })
      await deleteQuiz(db, qid)
      expect((await db.from('quizzes').select('id').eq('id', qid)).data).toEqual([])
      expect((await db.from('games').select('id').eq('code', code)).data).toEqual([])
      expect((await db.from('quiz_items').select('quiz_id').eq('quiz_id', qid)).data).toEqual([])
      expect((await db.from('questions').select('id').eq('id', q.id)).data).toHaveLength(1)
    } finally {
      await db.from('games').delete().eq('quiz_id', qid)
      await db.from('quizzes').delete().eq('id', qid)
      await db.from('themes').delete().eq('id', tid)
    }
  })

  it('supprimer un thème emporte ses questions et les retire des quiz', async () => {
    const tid = (await createTheme(db, 'Thème à supprimer test')).id
    const qid = (await createQuiz(db, 'Quiz suppression thème test')).id
    try {
      const q = await saveQuestion(db, { themeId: tid, format: 'swap-face', content, points: 1 })
      await setQuizItems(db, qid, [{ kind: 'question', questionId: q.id }, { kind: 'title', label: 'Pause' }])
      expect((await countQuestionsByTheme(db))[tid]).toBe(1)
      await deleteTheme(db, tid)
      expect((await db.from('themes').select('id').eq('id', tid)).data).toEqual([])
      expect((await db.from('questions').select('id').eq('id', q.id)).data).toEqual([])
      expect(await getQuizItemInputs(db, qid)).toEqual([{ kind: 'title', label: 'Pause' }])
    } finally {
      await db.from('quizzes').delete().eq('id', qid)
      await db.from('themes').delete().eq('id', tid)
    }
  })
}

if (process.env.SUPABASE_TEST === '1') {
  defineSuite()
} else {
  describe.skip('atelier (SUPABASE_TEST !== 1)', () => {})
}
