import type { GenerateRequest, ReplaceRequest, ReplaceResult } from '@/server/generate'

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

/** Éditeur de quiz : crée 6 questions Drapeaux, renvoie leurs identifiants et leurs pays. */
export async function requestDrapeauxPage(): Promise<{ questionIds: string[]; countries: string[] }> {
  return post<{ questionIds: string[]; countries: string[] }>('/api/host/generate/drapeaux')
}
