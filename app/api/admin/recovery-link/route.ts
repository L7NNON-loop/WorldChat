import { NextResponse } from 'next/server'
import { bearerUser } from '@/lib/server/auth-helpers'
import { siteOriginFromRequest } from '@/lib/server/site-url'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Creates a one-time password recovery link for an account. Administrators only.
 * Lets support hand the link to someone directly when email delivery is not available.
 */
export async function POST(request: Request) {
  const caller = await bearerUser(request)
  if (!caller) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })

  const admin = createAdminClient()
  const { data: callerPrivate } = await admin.from('profile_private').select('is_admin').eq('user_id', caller.id).maybeSingle()
  if (!callerPrivate?.is_admin) return NextResponse.json({ message: 'Acesso restrito.' }, { status: 403 })

  const body = (await request.json().catch(() => null)) as { uid?: unknown } | null
  const uid = typeof body?.uid === 'string' ? body.uid.trim() : ''
  if (!UUID_RE.test(uid)) return NextResponse.json({ message: 'Conta inválida.' }, { status: 400 })

  const { data: priv } = await admin.from('profile_private').select('email').eq('user_id', uid).maybeSingle()
  let email = (priv?.email ?? '').trim().toLowerCase()
  if (!email) {
    const { data: authUser } = await admin.auth.admin.getUserById(uid)
    email = (authUser?.user?.email ?? '').trim().toLowerCase()
  }
  if (!email) {
    return NextResponse.json(
      { message: 'Esta conta não tem email associado, por isso não é possível criar um link de recuperação.' },
      { status: 400 },
    )
  }

  // No redirect target: the link uses the token hash directly on /redefinir, so it does not
  // depend on the Auth redirect allowlist and works on any deployment domain.
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email })
  const tokenHash = data?.properties?.hashed_token
  if (error || !tokenHash) {
    return NextResponse.json(
      { message: 'Esta conta ainda não tem acesso de início de sessão. Não é possível gerar o link.' },
      { status: 404 },
    )
  }

  const origin = siteOriginFromRequest(request)
  return NextResponse.json({
    email,
    link: `${origin}/redefinir?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`,
  })
}
