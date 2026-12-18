/**
 * Met en ligne les emojis proposés aux joueurs (dossier `media/emojis` du stockage).
 *   npx tsx --env-file=.env.local scripts/import-emojis.ts            (essai : montre ce qui partirait)
 *   npx tsx --env-file=.env.local scripts/import-emojis.ts --envoyer  (envoie)
 * Dossier lu : scripts/local/emojis (jamais commité). Rien n'est jamais effacé en ligne.
 */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { avatarPath, isAvatarFile } from '@/lib/avatars'
import { listAvatarFiles } from '@/server/avatars'
import { getSupabaseAdmin } from '@/server/supabase-admin'

const DIR = 'scripts/local/emojis'
const SIDE = 256
const TYPES = { gif: 'image/gif', webp: 'image/webp' } as const

const slug = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 45).replace(/-+$/, '') || 'emoji'

/** Animé : reste animé, en GIF. Fixe : WebP léger, transparence gardée. Jamais agrandi. */
async function convert(raw: Buffer): Promise<{ data: Buffer; ext: keyof typeof TYPES }> {
  const meta = await sharp(raw).metadata()
  const animated = (meta.pages ?? 1) > 1
  const img = sharp(raw, { animated }).resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true })
  if (!animated) return { data: await img.webp({ quality: 88 }).toBuffer(), ext: 'webp' }
  const small = Math.max(meta.width ?? 0, meta.pageHeight ?? 0) <= SIDE
  // Un GIF prévu pour ne jouer qu'une fois se figerait : on le remet en boucle.
  const endless = meta.loop === 0
  return { data: meta.format === 'gif' && small && endless ? raw : await img.gif({ loop: 0 }).toBuffer(), ext: 'gif' }
}

async function main() {
  const send = process.argv.includes('--envoyer')
  const db = getSupabaseAdmin()
  const online = new Set(await listAvatarFiles(db))
  const used = new Set<string>()
  let total = 0, ok = 0
  for (const f of (await readdir(DIR, { recursive: true, withFileTypes: true })).filter((x) => x.isFile()).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!/\.(gif|webp|png|jpe?g|avif)$/i.test(f.name)) { console.log(`IGNORÉ   ${f.name} (pas une image acceptée)`); continue }
    try {
      const { data, ext } = await convert(await readFile(path.join(f.parentPath, f.name)))
      const base = slug(path.parse(f.name).name)
      let name = `${base}.${ext}`
      for (let i = 2; used.has(name); i++) name = `${base}-${i}.${ext}`
      used.add(name)
      if (!isAvatarFile(name)) throw new Error(`nom refusé : ${name}`)
      if (send) {
        const { error } = await db.storage.from('media').upload(avatarPath(name), data, { contentType: TYPES[ext], upsert: true, cacheControl: '86400' })
        if (error) throw new Error(error.message)
      }
      total += data.length; ok++
      console.log(`${online.has(name) ? 'remplacé' : 'nouveau '} ${name}  ${Math.round(data.length / 1024)} Ko${data.length > 600_000 ? '  ⚠ lourd' : ''}`)
    } catch (e) {
      console.log(`ÉCHEC    ${f.name} : ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const only = [...online].filter((n) => !used.has(n))
  console.log(`\n${ok} emoji(s), ${Math.round(total / 1024)} Ko au total. ${send ? 'Envoyés.' : 'Essai : rien n’a été envoyé.'}`)
  if (only.length) console.log(`Déjà en ligne, absents du dossier (gardés) : ${only.join(', ')}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
