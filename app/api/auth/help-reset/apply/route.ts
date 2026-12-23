import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { bearerUser } from '@/lib/server/auth-helpers'
import { readHelpResetToken } from '@/lib/server/help-reset-token'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Applies the password chosen in the sign-in help chat once the account holder confirms
 * by email. The verified recovery session identifies the account, so the current device
 * keeps its session after the password changes.
 */
export async function POST(request: Request) {
  if (!allowRequest(`helpapply:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ applied: false, message: 'Muitas tentativas.' }, { status: 429 })
  }

  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ applied: false, message: 'Sessão inválida.' }, { status: 401 })

  const admin = createAdminClient()
  const { data: pending } = await admin
    .from('password_reset_requests')
    .select('sealed_token, expires_at')
    .eq('user_id', user.id)
    .maybeSingle()
  if (!pending?.sealed_token) return NextResponse.json({ applied: false })

  if (Number(pending.expires_at ?? 0) <= Date.now()) {
    await admin.from('password_reset_requests').delete().eq('user_id', user.id)
    return NextResponse.json({ applied: false, expired: true })
  }

  const parsed = await readHelpResetToken(String(pending.sealed_token))
  if (!parsed || parsed.uid !== user.id) {
    await admin.from('password_reset_requests').delete().eq('user_id', user.id)
    return NextResponse.json({ applied: false })
  }

  const { error } = await admin.auth.admin.updateUserById(user.id, { password: parsed.password })
  if (error) {
    return NextResponse.json({ applied: false, message: 'Não foi possível atualizar a palavra-passe.' }, { status: 500 })
  }

  await admin.from('password_reset_requests').delete().eq('user_id', user.id)
  return NextResponse.json({ applied: true, email: user.email })
}
