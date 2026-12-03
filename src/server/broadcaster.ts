export interface Broadcaster {
  send(topic: string, event: string, payload: unknown): Promise<void>
}

export class RecordingBroadcaster implements Broadcaster {
  messages: { topic: string; event: string; payload: unknown }[] = []
  async send(topic: string, event: string, payload: unknown): Promise<void> {
    this.messages.push({ topic, event, payload })
  }
}

export const gameTopic = (code: string) => `game:${code}`
export const hostTopic = (hostChannel: string) => `host:${hostChannel}`

/** Diffusion via l'API REST Realtime de Supabase (clé secrète côté serveur). */
export class SupabaseBroadcaster implements Broadcaster {
  constructor(private url: string, private key: string) {}

  async send(topic: string, event: string, payload: unknown): Promise<void> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: this.key }
    // Les nouvelles clés (sb_secret_…) ne sont pas des JWT : pas d'en-tête Authorization pour elles.
    if (this.key.startsWith('eyJ')) headers.Authorization = `Bearer ${this.key}`
    const res = await fetch(`${this.url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ messages: [{ topic, event, payload, private: false }] }),
    })
    if (!res.ok) throw new Error(`Diffusion Realtime refusée (${res.status})`)
  }
}
