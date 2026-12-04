import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { fetchRemoteImage } from '@/server/remote-image'

const Body = z.object({ url: z.string().min(1).max(2000) })

export async function POST(req: Request) {
  try {
    await requireHost()
    const { url } = Body.parse(await readJson(req))
    const result = await fetchRemoteImage(url)
    if (!result.ok) return json({ error: result.error }, 422)
    return new Response(result.bytes as BodyInit, {
      headers: { 'Content-Type': result.type, 'Cache-Control': 'no-store' },
    })
  } catch (e) {
    return handleError(e)
  }
}
