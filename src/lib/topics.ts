export const gameTopic = (code: string) => `game:${code}`
/** Effets en direct pour la télé (réactions, « quelqu'un a répondu ») : rien n'en est gardé. */
export const fxTopic = (code: string) => `fx:${code}`
export const hostTopic = (hostChannel: string) => `host:${hostChannel}`
