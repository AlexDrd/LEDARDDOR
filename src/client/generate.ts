import type { GenerateRequest, MeasureScope, ReplaceRequest, ReplaceResult, ReserveRequest, SearchKind, SearchResult } from '@/server/generate'
import type { FormatId } from '@/formats/types'
import type { SwapCategory, SwapPerson } from '@/lib/generate/swap-pairs'

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? 'Génération impossible, réessaie.')
  return data
}

/** « Générer » : un contenu complet, prêt pour le formulaire. */
export async function requestGenerate(request: GenerateRequest): Promise<unknown> {
  return (await post<{ content: unknown }>('/api/host/generate', { mode: 'generate', request })).content
}

/** « Changer » : un seul élément. */
export async function requestReplace(request: ReplaceRequest): Promise<ReplaceResult> {
  return (await post<{ item: ReplaceResult }>('/api/host/generate', { mode: 'replace', request })).item
}



/** Swap Face : des duos de célébrités (même famille) à proposer ; `questionId` : la question qu'on modifie. */
export async function requestSwapPairs(body: { categories: SwapCategory[] | 'all'; questionId?: string }): Promise<[SwapPerson, SwapPerson][]> {
  return (await post<{ pairs: [SwapPerson, SwapPerson][] }>('/api/host/generate/swap-pairs', body)).pairs
}

/** Page d'un thème : « Remplir la réserve » ; renvoie le nombre de questions créées (et pourquoi on s'est arrêté avant, le cas échéant). */
export async function requestReserve(body: { themeId: string; count: number; request: ReserveRequest }): Promise<{ created: number; stopped?: string }> {
  return post<{ created: number; stopped?: string }>('/api/host/generate/reserve', body)
}

/**
 * Éditeur de quiz : pioche au hasard des questions jamais utilisées (et complète la réserve des drapeaux et des têtes).
 * `format: 'any'` : un jeu tiré au sort ; `like` : la question remplacée par ↻.
 */
export async function requestDraw(body: {
  format: FormatId | 'any'; count?: number; themeId?: string; quizId: string; exclude: string[]; like?: string
}): Promise<{
  choices: { id: string; theme: string; label: string; format: FormatId; points?: number; usedIn: string[] }[]
  missing: number
}> {
  return post('/api/host/quiz/draw', body)
}

/** Recherche par nom dans la base (suggestions des champs « Nom ») ; `signal` annule une recherche dépassée. */
export async function searchBase(
  kind: SearchKind, q: string, scope: MeasureScope & { questionId?: string } = {}, signal?: AbortSignal,
): Promise<SearchResult[]> {
  const params = new URLSearchParams({ kind, q })
  for (const [k, v] of Object.entries(scope)) if (v) params.set(k, String(v))
  const res = await fetch(`/api/host/search?${params}`, { cache: 'no-store', signal })
  const data = (await res.json().catch(() => ({}))) as { results?: SearchResult[]; error?: string }
  if (!res.ok) throw new Error(data.error ?? 'Recherche impossible.')
  return data.results ?? []
}
