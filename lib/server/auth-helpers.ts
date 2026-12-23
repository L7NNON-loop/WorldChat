import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

export const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ''

/** Stateless anon client for credential checks from route handlers (no cookies). */
export function createPasswordClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, anonKey(), {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  })
}

/** Mirrors api.ts normalizeUsername + usernameKey without importing client code. */
export function usernameKey(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\./g, '-')
}

/** Resolves an email or username handle to the account email using the service role. */
export async function resolveEmail(identifier: string): Promise<{ email?: string; status?: number; code?: string; message?: string }> {
  const value = identifier.trim().toLowerCase()
  if (!value) return { status: 400, code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }
  if (value.includes('@')) return { email: value }
  const key = usernameKey(value)
  if (!key) return { status: 400, code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }
  const admin = createAdminClient()
  const { data: profile } = await admin.from('profiles').select('id').eq('username_key', key).maybeSingle()
  if (!profile) return { status: 404, code: 'auth/user-not-found', message: 'Não existe conta com este nome de utilizador.' }
  const { data: priv } = await admin.from('profile_private').select('email').eq('user_id', profile.id).maybeSingle()
  if (!priv?.email) return { status: 404, code: 'auth/user-not-found', message: 'Não foi possível encontrar o email desta conta.' }
  return { email: String(priv.email).toLowerCase() }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Accepts either a new account id or a legacy Firebase uid (used in old invite links). */
export async function resolveInviter(invitedBy: string | null | undefined): Promise<string | null> {
  const raw = (invitedBy ?? '').trim()
  if (!raw) return null
  const admin = createAdminClient()
  if (UUID_RE.test(raw)) {
    const { data } = await admin.from('profiles').select('id').eq('id', raw).maybeSingle()
    return data?.id ?? null
  }
  const { data } = await admin.from('legacy_uid_map').select('user_id').eq('legacy_uid', raw).maybeSingle()
  return data?.user_id ?? null
}
