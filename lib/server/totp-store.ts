import { createAdminClient } from '@/lib/supabase/admin'

/**
 * TOTP records live in the private `identity` Storage bucket, readable only by the
 * service role. This keeps the feature self-contained without a database migration.
 */
const BUCKET = 'identity'

export type TotpRecord = {
  /** AES-256-GCM encrypted base32 secret. */
  secret: string
  enabled: boolean
  lastStep: number | null
  failed: number
  lockedUntil: number
  createdAt: number
  updatedAt: number
}

const recordPath = (uid: string) => `${uid}/security/totp.json`

export async function readTotpRecord(uid: string): Promise<TotpRecord | null> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.storage.from(BUCKET).download(recordPath(uid))
    if (error || !data) return null
    const raw = JSON.parse(await data.text()) as Partial<TotpRecord> | null
    if (!raw || typeof raw.secret !== 'string' || typeof raw.enabled !== 'boolean') return null
    return {
      secret: raw.secret,
      enabled: raw.enabled,
      lastStep: typeof raw.lastStep === 'number' ? raw.lastStep : null,
      failed: typeof raw.failed === 'number' && raw.failed > 0 ? Math.floor(raw.failed) : 0,
      lockedUntil: typeof raw.lockedUntil === 'number' && raw.lockedUntil > 0 ? raw.lockedUntil : 0,
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    }
  } catch {
    return null
  }
}

export async function writeTotpRecord(uid: string, record: TotpRecord): Promise<void> {
  const admin = createAdminClient()
  const body = new Blob([JSON.stringify(record)], { type: 'application/json' })
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(recordPath(uid), body, { contentType: 'application/json', upsert: true })
  if (error) throw new Error('Não foi possível guardar a configuração de segurança.')
}

export async function deleteTotpRecord(uid: string): Promise<void> {
  const admin = createAdminClient()
  await admin.storage
    .from(BUCKET)
    .remove([recordPath(uid)])
    .then(
      () => undefined,
      () => undefined,
    )
}
