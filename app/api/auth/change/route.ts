import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { bearerUser } from '@/lib/server/auth-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Lets an account that is signed in on this device choose a new password directly, without an email code. */
export async function POST(request: Request) {
  if (!allowRequest(`changepw:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: 'Muitas tentativas. Tente novamente dentro de alguns minutos.' },
      { status: 429 },
    )
  }

  const user = await bearerUser(request)
  if (!user) {
    return NextResponse.json({ code: 'auth/no-current-user', message: 'A sessão expirou. Entre novamente.' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 6) {
    return NextResponse.json(
      { code: 'auth/weak-password', message: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' },
      { status: 400 },
    )
  }
  if (password.length > 72) {
    return NextResponse.json({ code: 'auth/weak-password', message: 'A palavra-passe é demasiado longa.' }, { status: 400 })
  }

  const { error } = await createAdminClient().auth.admin.updateUserById(user.id, { password })
  if (error) {
    return NextResponse.json(
      { code: 'auth/unknown', message: 'Não foi possível mudar a palavra-passe agora. Tente novamente.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true })
}
