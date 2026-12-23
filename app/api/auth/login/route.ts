import { NextResponse } from 'next/server'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { identifier?: unknown; password?: unknown } | null
  if (!body || typeof body.identifier !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ message: 'Pedido inválido.' }, { status: 400 })
  }
  const identifier = body.identifier.slice(0, 200)
  const password = body.password.slice(0, 200)
  if (!identifier.trim() || !password) {
    return NextResponse.json({ code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }, { status: 400 })
  }

  const resolved = await resolveEmail(identifier)
  if (!resolved.email) {
    return NextResponse.json({ code: resolved.code, message: resolved.message }, { status: resolved.status ?? 404 })
  }

  const supabase = createPasswordClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email: resolved.email, password })
  if (error || !data.session) {
    return NextResponse.json(
      { code: 'auth/invalid-credential', message: 'Email, nome de utilizador ou palavra-passe incorretos.' },
      { status: 401 },
    )
  }
  return NextResponse.json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  })
}
