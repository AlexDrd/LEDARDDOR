import { getDeps } from '@/server/deps'
import { getHostSnapshot, hostAction, type HostCommand } from '@/server/game-service'

// Variables d'environnement : fournies par le script npm (`tsx --env-file=.env.local`).
// Usage : tsx scripts/dev-host.ts CODE ACTION [args]
//   start | next | prev | toggleScores | end | snapshot
//   acceptAttempt ATTEMPT_ID | adjustScore TEAM_ID POINTS bonus|correction
const [code, type, ...args] = process.argv.slice(2)
const SIMPLE = ['start', 'next', 'prev', 'toggleScores', 'end'] as const
type Simple = (typeof SIMPLE)[number]

function usage(): never {
  console.error('Usage : dev-host CODE start|next|prev|toggleScores|end|snapshot | acceptAttempt ID | adjustScore TEAM_ID POINTS bonus|correction')
  process.exit(1)
}

async function main() {
  if (!code) usage()
  const c = code.toUpperCase()
  const deps = getDeps()
  if (type === 'snapshot') {
    console.log(JSON.stringify(await getHostSnapshot(deps, c), null, 2))
    return
  }
  let cmd: HostCommand
  if (SIMPLE.includes(type as Simple)) cmd = { type: type as Simple }
  else if (type === 'acceptAttempt' && args[0]) cmd = { type, attemptId: args[0] }
  else if (type === 'adjustScore' && args.length === 3 && Number.isInteger(Number(args[1])) && (args[2] === 'bonus' || args[2] === 'correction')) {
    cmd = { type, teamId: args[0], points: Number(args[1]), reason: args[2] }
  } else usage()
  await hostAction(deps, c, cmd)
  console.log(`ok ${type}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
