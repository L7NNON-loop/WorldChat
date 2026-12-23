export { ADMIN_EMAIL } from './constants'

export const SUPPORT_EMAIL = 'worldchat@supporte.co.mz'
export const SUPPORT_PHONE = '+258 4704470'

export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
)
