import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { resolveEmail } from '@/lib/server/auth-helpers'
import { readDeviceTrustToken } from '@/lib/server/device-trust'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Changes the password straight away, without email or a confirmation tap, when the request
 * comes from a device where that account is or was signed in. The device proves this with a
 * signed trust token that the server only ever issued to a valid session of the same account.
 */
export async function POST(request: Request) {
  if (!allowRequest(`helpdirect:${clientIp(request)}`, 8, 10 * 60 * 1000)) {
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: 'Muitas tentativas. Tente novamente dentro de alguns minutos.' },
      { status: 429 },
    )
  }

  const body = (await request.json().catch(() => null)) as
    | { identifier?: unknown; password?: unknown; deviceTokens?: unknown }
    | null
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim().slice(0, 200) : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!identifier) {
    return NextResponse.json({ code: 'auth/missing-identifier', message: 'Escreva o email da sua conta.' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json(
      { code: 'auth/weak-password', message: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' },
      { status: 400 },
    )
  }
  if (password.length > 72) {
    return NextResponse.json({ code: 'auth/weak-password', message: 'A palavra-passe é demasiado longa.' }, { status: 400 })
  }

  const resolved = await resolveEmail(identifier)
  if (!resolved.email || !resolved.uid) {
    return NextResponse.json(
      { code: 'auth/user-not-found', message: 'Não encontrámos nenhuma conta com esses dados.' },
      { status: 404 },
    )
  }
  const uid = resolved.uid

  const rawTokens = Array.isArray(body?.deviceTokens) ? body.deviceTokens.slice(0, 8) : []
  const trusted = rawTokens.some((token) => readDeviceTrustToken(token)?.uid === uid)
  if (!trusted) {
    return NextResponse.json(
      {
        code: 'auth/no-trusted-device',
        message:
          'Esta conta não tem sessão guardada neste dispositivo. Confirme por email ou abra a app num dispositivo onde a conta esteja ligada.',
      },
      { status: 403 },
    )
  }

  const admin = createAdminClient()
  const { error } = await admin.auth.admin.updateUserById(uid, { password })
  if (error) {
    return NextResponse.json(
      { code: 'auth/unknown', message: 'Não foi possível mudar a palavra-passe agora. Tente novamente.' },
      { status: 500 },
    )
  }

  await admin.from('password_reset_requests').delete().eq('user_id', uid)
  return NextResponse.json({ ok: true })
}
