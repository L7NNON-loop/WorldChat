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

type ResolvedAccount = { uid?: string; email?: string; status?: number; code?: string; message?: string }

/** Resolves an email or username handle to the account email and id using the service role. */
export async function resolveEmail(identifier: string): Promise<ResolvedAccount> {
  const value = identifier.trim().toLowerCase()
  if (!value) return { status: 400, code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }
  const admin = createAdminClient()
  if (value.includes('@')) {
    const { data } = await admin.from('profile_private').select('user_id').eq('email', value).maybeSingle()
    return { email: value, ...(data?.user_id ? { uid: String(data.user_id) } : {}) }
  }
  const key = usernameKey(value)
  if (!key) return { status: 400, code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }
  const { data: profile } = await admin.from('profiles').select('id').eq('username_key', key).maybeSingle()
  if (!profile) return { status: 404, code: 'auth/user-not-found', message: 'Não existe conta com este nome de utilizador.' }
  const { data: priv } = await admin.from('profile_private').select('email').eq('user_id', profile.id).maybeSingle()
  if (!priv?.email) return { status: 404, code: 'auth/user-not-found', message: 'Não foi possível encontrar o email desta conta.' }
  return { uid: String(profile.id), email: String(priv.email).toLowerCase() }
}

/** Verifies the Supabase access token sent as a Bearer header. */
export async function bearerUser(request: Request): Promise<{ id: string; email: string } | null> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null
  try {
    const { data, error } = await createAdminClient().auth.getUser(token)
    if (error || !data.user) return null
    return { id: data.user.id, email: data.user.email ?? '' }
  } catch {
    return null
  }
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
