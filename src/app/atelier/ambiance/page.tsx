import { connection } from 'next/server'
import { AtelierShell } from '@/components/AtelierShell'
import { listAmbiance } from '@/server/ambiance'
import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { AmbianceEditor } from './ambiance-editor'

async function Editor() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  return <AmbianceEditor versions={await listAmbiance(getSupabaseAdmin())} />
}

export default function AmbiancePage() {
  return (
    <AtelierShell title="Sons et images" back={{ href: '/atelier', label: 'Atelier' }}>
      <Editor />
    </AtelierShell>
  )
}
