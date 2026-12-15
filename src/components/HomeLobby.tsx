import { connection } from 'next/server'
import { getDeps } from '@/server/deps'
import { currentLobbyCode } from '@/server/lobby'
import { JoinCodeForm } from './JoinCodeForm'
import { LobbyJoin } from './LobbyJoin'

/** Accueil : le QR de la soirée au salon s'il y en a une, sinon le champ « Code de la soirée ». */
export async function HomeJoin() {
  await connection() // lu à chaque requête, jamais prérendu
  let code: string | null = null
  try {
    code = await currentLobbyCode(getDeps().store)
  } catch {
    // Configuration absente (getDeps) : accueil sans QR.
  }
  return code ? <LobbyJoin code={code} /> : <JoinCodeForm compact />
}
