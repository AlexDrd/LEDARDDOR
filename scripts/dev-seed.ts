import { randomUUID } from 'node:crypto'
import { deriveSwappedNames, type SwapFaceContent } from '@/formats/swap-face/definition'
import { getDeps } from '@/server/deps'
import { createGame } from '@/server/game-service'
import { getSupabaseAdmin } from '@/server/supabase-admin'

process.loadEnvFile('.env.local')

const db = getSupabaseAdmin()

function ok<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what} : ${r.error.message}`)
  return r.data
}

async function upload(label: string, bg: string): Promise<string> {
  const key = `${randomUUID()}.svg`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${bg}"/><text x="300" y="360" font-size="200" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">${label}</text></svg>`
  const r = await db.storage.from('media').upload(key, svg, { contentType: 'image/svg+xml' })
  if (r.error) throw new Error(`upload : ${r.error.message}`)
  return key
}

async function swapQuestion(themeId: string, n: number, a: [string, string], b: [string, string], colors: [string, string, string]) {
  const personA = { first: a[0], last: a[1] }
  const personB = { first: b[0], last: b[1] }
  const content: SwapFaceContent = {
    personA,
    personB,
    swappedNames: deriveSwappedNames(personA, personB),
    swapImages: [await upload(`SWAP ${n}`, colors[0])],
    originalImages: [await upload('A', colors[1]), await upload('B', colors[2])],
  }
  const row = ok(await db.from('questions').insert({ theme_id: themeId, format: 'swap-face', content, points: 1 }).select('id').single(), 'question') as { id: string }
  return row.id
}

async function main() {
  const theme = ok(await db.from('themes').insert({ name: 'Démo' }).select('id').single(), 'thème') as { id: string }
  const q1 = await swapQuestion(theme.id, 1, ['Lionel', 'Messi'], ['Vladimir', 'Putin'], ['#B8864B', '#2A9D8F', '#E76F51'])
  const q2 = await swapQuestion(theme.id, 2, ['Margot', 'Robbie'], ['Snoop', 'Dogg'], ['#7B2CBF', '#1D7BF2', '#E63946'])
  const quiz = ok(await db.from('quizzes').insert({ title: 'Quiz démo' }).select('id').single(), 'quiz') as { id: string }
  const items = [
    { kind: 'title', label: "Le Dard d'Or", question_id: null },
    { kind: 'question', label: null, question_id: q1 },
    { kind: 'scores', label: null, question_id: null },
    { kind: 'question', label: null, question_id: q2 },
  ].map((i, position) => ({ quiz_id: quiz.id, position, ...i }))
  ok(await db.from('quiz_items').insert(items), 'éléments du quiz')
  const { code } = await createGame(getDeps(), {
    quizId: quiz.id,
    teams: [{ name: 'Les Rouges', color: '#E63946' }, { name: 'Les Bleus', color: '#1D7BF2' }],
  })
  console.log(`code=${code} quizId=${quiz.id}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
