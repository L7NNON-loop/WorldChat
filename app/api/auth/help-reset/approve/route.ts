import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { readHelpResetToken } from '@/lib/server/help-reset-token'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

// Single-use guard for the lifetime of this server instance; tokens are also short-lived.
const usedTokens = new Map<string, number>()

function prune(now: number) {
  for (const [jti, exp] of usedTokens) if (exp <= now) usedTokens.delete(jti)
}

export async function POST(request: Request) {
  if (!allowRequest(`helpapprove:${clientIp(request)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ message: 'Muitas tentativas. Tente novamente mais tarde.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (!token || token.length > 4096) {
    return NextResponse.json({ message: 'Pedido inválido.' }, { status: 400 })
  }

  const parsed = await readHelpResetToken(token)
  if (!parsed) {
    return NextResponse.json(
      { code: 'auth/help-token-invalid', message: 'Este pedido expirou ou já não é válido. Peça ajuda novamente no ecrã de início de sessão.' },
      { status: 400 },
    )
  }

  const now = Date.now()
  prune(now)
  if (usedTokens.has(parsed.jti)) {
    return NextResponse.json(
      { code: 'auth/help-token-used', message: 'Este pedido já foi utilizado. Entre com a nova palavra-passe.' },
      { status: 409 },
    )
  }

  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.updateUserById(parsed.uid, { password: parsed.password })
  if (error || !data.user) {
    return NextResponse.json(
      { code: 'auth/unknown', message: 'Não foi possível atualizar a palavra-passe. Peça ajuda novamente.' },
      { status: 500 },
    )
  }

  usedTokens.set(parsed.jti, now + 16 * 60 * 1000)
  if (usedTokens.size > 500) prune(now)

  return NextResponse.json({ ok: true, email: data.user.email ?? '' })
}
