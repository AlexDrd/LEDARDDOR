import type { GameRow, GameStore } from './store'

/** Code de la soirée au salon la plus récente (`games` : plus récentes d'abord), sinon null. */
export function lobbyCode(games: readonly GameRow[]): string | null {
  return games.find((g) => g.state.phase === 'lobby')?.code ?? null
}

/** Page /tv : la soirée ouverte (au salon ou en jeu) la plus récente, sinon null. */
export function latestCode(games: readonly GameRow[]): string | null {
  return games.find((g) => g.state.phase !== 'ended')?.code ?? null
}

/** Même chose depuis la base ; base injoignable : null (l'accueil s'affiche quand même, sans QR). */
export async function currentLobbyCode(store: Pick<GameStore, 'listActiveGames'>): Promise<string | null> {
  try {
    return lobbyCode(await store.listActiveGames())
  } catch {
    return null
  }
}
