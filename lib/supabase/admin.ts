import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Service-role client for trusted server code (auth admin, push delivery). Never import from client components. */
export function createAdminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error('Supabase service role key is not configured')
  return createClient(process.env.SUPABASE_URL!, key, { auth: { autoRefreshToken: false, persistSession: false } })
}
