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
