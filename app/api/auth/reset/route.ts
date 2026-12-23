import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'
import { siteOriginFromRequest } from '@/lib/server/site-url'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasResetEmailProvider, sendResetEmailViaProvider } from '@/lib/server/reset-email'
import { sendPushToUid } from '@/lib/server/push-send'

export const runtime = 'nodejs'

// Short per-address cooldown so repeated taps do not burn the email quota.
const cooldowns = new Map<string, number>()
const COOLDOWN_MS = 45_000

async function recoveryTokenHash(email: string): Promise<string> {
  try {
    // Only the hashed token is used, so no redirect allowlist is involved.
    const { data } = await createAdminClient().auth.admin.generateLink({ type: 'recovery', email })
    return data?.properties?.hashed_token ?? ''
  } catch {
    return ''
  }
}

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

  const email = resolved.email.toLowerCase()
  const now = Date.now()
  if (now - (cooldowns.get(email) ?? 0) < COOLDOWN_MS) {
    return NextResponse.json(
      { code: 'auth/reset-cooldown', message: 'Já pedimos um link há pouco. Verifique o seu email ou aguarde um minuto.' },
      { status: 429 },
    )
  }
  cooldowns.set(email, now)
  if (cooldowns.size > 500) {
    for (const [key, at] of cooldowns) if (now - at > COOLDOWN_MS) cooldowns.delete(key)
  }

  // The recovery link must open on the deployed site, never on a localhost redirect URL.
  const origin = siteOriginFromRequest(request)
  const redirectTo = `${origin}/redefinir`
  const linkFor = (hashedToken: string) => `${origin}/redefinir?token_hash=${encodeURIComponent(hashedToken)}&type=recovery`

  let tokenHash = ''

  // 1) Own mail provider (Gmail SMTP or Resend), using a link we control end to end.
  // The token stays unused until the browser opens /redefinir, so link scanners cannot burn it.
  if (hasResetEmailProvider()) {
    tokenHash = await recoveryTokenHash(email)
    if (tokenHash && (await sendResetEmailViaProvider(email, linkFor(tokenHash)))) {
      return NextResponse.json({ email, channel: 'email' })
    }
  }

  // 2) Supabase's own mailer: delivers once custom SMTP is configured in the project.
  const supabase = createPasswordClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  if (!error) return NextResponse.json({ email, channel: 'email' })

  // 3) Email delivery blocked (shared SMTP limits): reach the account's own devices via Web Push.
  if (resolved.uid) {
    try {
      if (!tokenHash) tokenHash = await recoveryTokenHash(email)
      if (tokenHash) {
        const sent = await sendPushToUid(resolved.uid, {
          kind: 'system',
          title: 'WorldChat · Nova palavra-passe',
          body: 'Toque para definir uma nova palavra-passe. O link expira em breve.',
          url: `/redefinir?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`,
          tag: `reset-${resolved.uid}`,
        })
        if (sent.sent > 0) return NextResponse.json({ email, channel: 'push' })
      }
    } catch {
      /* fall through to the error below */
    }
  }

  // Nothing was delivered, so let the person try again without waiting for the cooldown.
  cooldowns.delete(email)
  return NextResponse.json(
    {
      code: 'auth/reset-unavailable',
      message:
        'Não foi possível enviar o email de recuperação agora. Tente novamente mais tarde ou fale com o suporte para receber um link de recuperação.',
    },
    { status: 502 },
  )
}
