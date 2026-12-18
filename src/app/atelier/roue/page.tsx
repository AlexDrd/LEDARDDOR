import { connection } from 'next/server'
import { AtelierShell } from '@/components/AtelierShell'
import { DEFAULT_WHEEL } from '@/lib/wheel'
import { listAmbiance } from '@/server/ambiance'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadWheelConfig } from '@/server/wheel'
import { WheelEditor } from './wheel-editor'

async function Editor() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const db = getSupabaseAdmin()
  const [config, versions] = await Promise.all([loadWheelConfig(db), listAmbiance(db)])
  return <WheelEditor initial={config ?? DEFAULT_WHEEL} versions={versions} />
}

export default function WheelPage() {
  return (
    <AtelierShell title="La roue des jokers" back={{ href: '/atelier', label: 'Atelier' }}>
      <Editor />
    </AtelierShell>
  )
}
