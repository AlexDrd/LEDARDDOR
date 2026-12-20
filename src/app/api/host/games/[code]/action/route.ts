import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { hostAction, type HostCommand } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'
import { AMBIANCE_SWITCHES, MAX_VOLUME, VOLUME_STEP } from '@/lib/ambiance'
import { HEX_COLOR } from '@/lib/team-colors'

const Volume = z.number().min(0).max(MAX_VOLUME).multipleOf(VOLUME_STEP)
const Command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('next') }),
  z.object({ type: z.literal('nextFrom'), index: z.number().int().min(0).max(10000), step: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('prev') }),
  z.object({
    type: z.literal('goTo'),
    index: z.number().int().min(0).max(10000),
    end: z.number().int().min(0).max(10000).optional(),
    fresh: z.boolean().optional(),
  }),
  z.object({ type: z.literal('toggleScores') }),
  z.object({ type: z.literal('end') }),
  z.object({ type: z.literal('skipTurn'), deadline: z.number().int() }),
  z.object({
    type: z.literal('duelJudge'),
    ok: z.boolean(),
    face: z.number().int().min(0).max(29).optional(),
    teamId: z.uuid().optional(),
    expected: z.number().int().min(0).max(1000),
  }),
  z.object({ type: z.literal('duelUndo'), expected: z.number().int().min(0).max(1000) }),
  z.object({ type: z.literal('duelTimer'), expected: z.number().int().min(0).max(1000), on: z.boolean() }),
  z.object({ type: z.literal('duelAddWords'), expected: z.number().int().min(0).max(1000), words: z.number().int().min(0).max(60) }),
  z.object({ type: z.literal('acceptAttempt'), attemptId: z.uuid() }),
  z.object({ type: z.literal('assignPlayer'), playerId: z.uuid(), teamId: z.uuid().nullable() }),
  z.object({ type: z.literal('removePlayer'), playerId: z.uuid() }),
  z.object({ type: z.literal('autoAssign') }),
  z.object({
    type: z.literal('close'),
  }),
  z.object({
    type: z.literal('updateTeam'),
    teamId: z.uuid(),
    name: z.string().max(30).optional(),
    color: z.string().regex(HEX_COLOR).optional(),
  }),
  z.object({ type: z.literal('wheelOpen'), teamId: z.uuid() }),
  z.object({ type: z.literal('wheelShow') }),
  z.object({ type: z.literal('wheelSpin'), spin: z.number().int().min(1).max(100000) }),
  z.object({ type: z.literal('wheelRespin'), spin: z.number().int().min(1).max(100000) }),
  z.object({ type: z.literal('wheelApply'), spin: z.number().int().min(1).max(100000) }),
  z.object({ type: z.literal('wheelClose') }),
  z.object({ type: z.literal('wheelSound'), case: z.string().min(1).max(40).nullable().optional() }),
  z.object({ type: z.literal('horn') }),
  z.object({ type: z.literal('ambiance'), key: z.enum(AMBIANCE_SWITCHES), on: z.boolean() }),
  z.object({ type: z.literal('elevatorVolume'), volume: Volume }),
  z.object({ type: z.literal('soundVolume'), volume: Volume }),
  z.object({ type: z.literal('calcPhones'), on: z.boolean() }),
  z.object({ type: z.literal('jingleMute'), teamId: z.uuid(), muted: z.boolean() }),
  z.object({ type: z.literal('jingleRemove'), teamId: z.uuid() }),
  z.object({ type: z.literal('jingleVolume'), teamId: z.uuid(), volume: Volume }),
  z.object({ type: z.literal('wheelLock'), locked: z.boolean() }),
  z.object({ type: z.literal('heldRemove'), id: z.number().int().min(1).max(100000) }),
  z.object({
    type: z.literal('adjustScore'),
    teamId: z.uuid(),
    points: z.number().int().min(-1000).max(1000),
    reason: z.enum(['bonus', 'correction']),
  }),
])

export async function POST(req: Request, { params }: Ctx) {
  try {
    await requireHost()
    const { code } = await params
    const cmd: HostCommand = Command.parse(await readJson(req))
    await hostAction(getDeps(), normalizeCode(code), cmd)
    return json({ ok: true })
  } catch (e) {
    return handleError(e)
  }
}
