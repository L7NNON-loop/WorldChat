import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { resolveInviter } from '@/lib/server/auth-helpers'

export const runtime = 'nodejs'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown; invitedBy?: unknown } | null
  if (!body || typeof body.email !== 'string' || typeof body.password !== 'string') {
    return NextResponse.json({ message: 'Pedido inválido.' }, { status: 400 })
  }
  const email = body.email.trim().toLowerCase().slice(0, 254)
  const password = body.password
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ code: 'auth/invalid-email', message: 'Email inválido.' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json({ code: 'auth/weak-password', message: 'A palavra-passe deve ter pelo menos 6 caracteres.' }, { status: 400 })
  }

  let inviter: string | null = null
  try {
    inviter = await resolveInviter(typeof body.invitedBy === 'string' ? body.invitedBy : null)
  } catch {
    inviter = null
  }

  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: '', invited_by: inviter },
  })
  if (error || !data.user) {
    const message = error?.message ?? ''
    if (/already|registered|exists/i.test(message)) {
      return NextResponse.json(
        { code: 'auth/email-already-in-use', message: 'Este email já está registado. Entre com a sua conta.' },
        { status: 409 },
      )
    }
    return NextResponse.json({ code: 'auth/unknown', message: 'Não foi possível criar a conta. Tente novamente.' }, { status: 500 })
  }

  const uid = data.user.id
  if (inviter && inviter !== uid) {
    await admin.from('profiles').update({ invited_by: inviter }).eq('id', uid)
    await admin
      .from('referrals')
      .upsert({ inviter_id: inviter, invited_id: uid, created_at: Date.now() }, { onConflict: 'inviter_id,invited_id' })
  }
  return NextResponse.json({ ok: true })
}
