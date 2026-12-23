import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'
import { siteOriginFromRequest } from '@/lib/server/site-url'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!allowRequest(`reset:${clientIp(request)}`, 8, 10 * 60 * 1000)) {
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: 'Muitas tentativas. Tente novamente mais tarde.' },
      { status: 429 },
    )
  }

  const body = (await request.json().catch(() => null)) as { identifier?: unknown } | null
  if (!body || typeof body.identifier !== 'string' || !body.identifier.trim()) {
    return NextResponse.json({ code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }, { status: 400 })
  }

  const resolved = await resolveEmail(body.identifier.slice(0, 200))
  if (!resolved.email) {
    return NextResponse.json({ code: resolved.code, message: resolved.message }, { status: resolved.status ?? 404 })
  }

  // The recovery link must open on the deployed site, never on a localhost redirect URL.
  const origin = siteOriginFromRequest(request)
  const redirectTo = `${origin}/redefinir`

  const supabase = createPasswordClient()
  const { error } = await supabase.auth.resetPasswordForEmail(resolved.email, { redirectTo })
  if (error) {
    const limited = /rate|limit/i.test(error.message ?? '')
    return NextResponse.json(
      {
        code: limited ? 'auth/too-many-requests' : 'auth/unknown',
        message: limited ? 'Muitas tentativas. Tente novamente mais tarde.' : 'Não foi possível enviar o email de recuperação.',
      },
      { status: limited ? 429 : 500 },
    )
  }
  return NextResponse.json({ email: resolved.email })
}
