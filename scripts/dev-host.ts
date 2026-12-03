import { getDeps } from '@/server/deps'
import { hostAction } from '@/server/game-service'

process.loadEnvFile('.env.local')

// Usage : tsx scripts/dev-host.ts CODE ACTION [arg]   (start | next | prev | toggleScores | end)
const [code, type] = process.argv.slice(2)
const ACTIONS = ['start', 'next', 'prev', 'toggleScores', 'end'] as const
type Kind = (typeof ACTIONS)[number]

if (!code || !ACTIONS.includes(type as Kind)) {
  console.error(`Usage : tsx scripts/dev-host.ts CODE ${ACTIONS.join('|')}`)
  process.exit(1)
}

hostAction(getDeps(), code.toUpperCase(), { type: type as Kind })
  .then(() => console.log(`ok ${type}`))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
