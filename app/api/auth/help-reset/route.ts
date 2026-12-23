import { NextResponse } from 'next/server'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { resolveEmail } from '@/lib/server/auth-helpers'
import { createHelpResetToken } from '@/lib/server/help-reset-token'
import { sendPushToUid } from '@/lib/server/push-send'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

const cooldowns = new Map<string, number>()
const COOLDOWN_MS = 45_000

function maskEmail(email: string) {
  const [name, domain] = email.split('@')
  if (!name || !domain) return email
  const visible = name.slice(0, Math.min(2, name.length))
  return `${visible}${'•'.repeat(Math.max(2, name.length - visible.length))}@${domain}`
}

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
      { code: 'auth/reset-cooldown', message: 'Já enviámos um pedido há pouco. Verifique as notificações do seu dispositivo.' },
      { status: 429 },
    )
  }

  const admin = createAdminClient()
  const { data: devices } = await admin.from('push_subscriptions').select('id').eq('uid', uid).limit(1)
  if (!devices?.length) {
    return NextResponse.json(
      {
        code: 'auth/no-approval-device',
        message:
          'Esta conta não tem nenhum dispositivo com notificações ativas, por isso não conseguimos confirmar o pedido com segurança. Entre com a palavra-passe atual ou contacte o suporte.',
      },
      { status: 409 },
    )
  }

  let token = ''
  try {
    token = (await createHelpResetToken(uid, password)).token
  } catch {
    return NextResponse.json({ code: 'auth/unknown', message: 'Não foi possível preparar o pedido agora.' }, { status: 500 })
  }

  cooldowns.set(uid, now)
  if (cooldowns.size > 500) {
    for (const [key, at] of cooldowns) if (now - at > COOLDOWN_MS) cooldowns.delete(key)
  }

  try {
    const sent = await sendPushToUid(uid, {
      kind: 'system',
      title: 'WorldChat · Aprovar nova palavra-passe',
      body: 'Toque para confirmar a nova palavra-passe pedida no ecrã de início de sessão.',
      url: `/redefinir/aprovar?t=${encodeURIComponent(token)}`,
      tag: `help-reset-${uid}`,
    })
    if (sent.sent > 0) {
      return NextResponse.json({ ok: true, channel: 'push', email: maskEmail(email), devices: sent.sent })
    }
  } catch {
    /* reported below */
  }

  cooldowns.delete(uid)
  return NextResponse.json(
    {
      code: 'auth/approval-unavailable',
      message: 'Não foi possível contactar os seus dispositivos agora. Tente novamente dentro de alguns minutos.',
    },
    { status: 502 },
  )
}
