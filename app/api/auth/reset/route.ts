import { NextResponse } from 'next/server'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { identifier?: unknown } | null
  if (!body || typeof body.identifier !== 'string' || !body.identifier.trim()) {
    return NextResponse.json({ code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }, { status: 400 })
  }

  const resolved = await resolveEmail(body.identifier.slice(0, 200))
  if (!resolved.email) {
    return NextResponse.json({ code: resolved.code, message: resolved.message }, { status: resolved.status ?? 404 })
  }

  const origin = request.headers.get('origin') ?? new URL(request.url).origin
  const base = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${origin}/auth/callback`
  const redirectTo = `${base}${base.includes('?') ? '&' : '?'}next=${encodeURIComponent('/redefinir')}`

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
