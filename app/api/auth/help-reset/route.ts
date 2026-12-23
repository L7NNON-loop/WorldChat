import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'
import { createHelpResetToken } from '@/lib/server/help-reset-token'
import { hasResetEmailProvider, sendResetEmailViaProvider } from '@/lib/server/reset-email'
import { sendPushToUid } from '@/lib/server/push-send'
import { siteOriginFromRequest } from '@/lib/server/site-url'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const cooldowns = new Map<string, number>()
const COOLDOWN_MS = 45_000
const REQUEST_TTL_MS = 16 * 60 * 1000

function maskEmail(email: string) {
  const [name, domain] = email.split('@')
  if (!name || !domain) return email
  const visible = name.slice(0, Math.min(2, name.length))
  return `${visible}${'•'.repeat(Math.max(2, name.length - visible.length))}@${domain}`
}

/**
 * Stores the password chosen in the sign-in help chat and emails a confirmation link.
 * Opening that link on any device applies the password and starts the session there.
 */
export async function POST(request: Request) {
  if (!allowRequest(`helpreset:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: 'Muitas tentativas. Tente novamente dentro de alguns minutos.' },
      { status: 429 },
    )
  }

  const body = (await request.json().catch(() => null)) as { identifier?: unknown; password?: unknown } | null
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
  const email = resolved.email.toLowerCase()
  const now = Date.now()
  if (now - (cooldowns.get(uid) ?? 0) < COOLDOWN_MS) {
    return NextResponse.json(
      { code: 'auth/reset-cooldown', message: 'Já enviámos um pedido há pouco. Verifique o seu email ou aguarde um minuto.' },
      { status: 429 },
    )
  }

  const admin = createAdminClient()
  let token = ''
  try {
    token = (await createHelpResetToken(uid, password)).token
  } catch {
    return NextResponse.json({ code: 'auth/unknown', message: 'Não foi possível preparar o pedido agora.' }, { status: 500 })
  }

  const { error: storeError } = await admin.from('password_reset_requests').upsert(
    { user_id: uid, sealed_token: token, created_at: now, expires_at: now + REQUEST_TTL_MS },
    { onConflict: 'user_id' },
  )
  if (storeError) {
    return NextResponse.json({ code: 'auth/unknown', message: 'Não foi possível preparar o pedido agora.' }, { status: 500 })
  }

  cooldowns.set(uid, now)
  if (cooldowns.size > 500) {
    for (const [key, at] of cooldowns) if (now - at > COOLDOWN_MS) cooldowns.delete(key)
  }

  const origin = siteOriginFromRequest(request)
  const redirectTo = `${origin}/redefinir`

  // 1) Own mail provider first: the link uses a token hash on our own /redefinir page,
  // so it never depends on Supabase's dashboard redirect allowlist.
  if (hasResetEmailProvider()) {
    try {
      const { data } = await admin.auth.admin.generateLink({ type: 'recovery', email })
      const hashed = data?.properties?.hashed_token ?? ''
      const link = `${origin}/redefinir?token_hash=${encodeURIComponent(hashed)}&type=recovery`
      if (hashed && (await sendResetEmailViaProvider(email, link))) {
        return NextResponse.json({ ok: true, channel: 'email', email: maskEmail(email) })
      }
    } catch {
      /* try the next channel */
    }
  }

  // 2) Supabase's built-in recovery email, as a fallback when no mail provider is set.
  try {
    const supabase = createPasswordClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    if (!error) return NextResponse.json({ ok: true, channel: 'email', email: maskEmail(email) })
  } catch {
    /* try the next channel */
  }

  // 3) Last resort: alert the account's own devices with the approval link.
  try {
    const sent = await sendPushToUid(uid, {
      kind: 'system',
      title: 'WorldChat · Nova palavra-passe',
      body: 'Toque para confirmar a nova palavra-passe pedida no ecrã de início de sessão.',
      url: `/redefinir/aprovar?t=${encodeURIComponent(token)}`,
      tag: `help-reset-${uid}`,
    })
    if (sent.sent > 0) {
      return NextResponse.json({ ok: true, channel: 'push', email: maskEmail(email) })
    }
  } catch {
    /* reported below */
  }

  await admin.from('password_reset_requests').delete().eq('user_id', uid)
  cooldowns.delete(uid)
  return NextResponse.json(
    {
      code: 'auth/approval-unavailable',
      message:
        'Não foi possível enviar a confirmação agora. Tente novamente dentro de alguns minutos ou use «Enviar link por email».',
    },
    { status: 502 },
  )
}
