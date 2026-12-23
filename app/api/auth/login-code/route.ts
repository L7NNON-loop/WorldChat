import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { createPasswordClient, resolveEmail } from '@/lib/server/auth-helpers'
import { decryptTotpSecret, verifyTotp } from '@/lib/server/totp'
import { readTotpRecord, writeTotpRecord } from '@/lib/server/totp-store'

export const runtime = 'nodejs'

const LOCK_MS = 10 * 60 * 1000
const MAX_FAILURES = 5

const invalid = () =>
  NextResponse.json(
    { code: 'auth/invalid-code', message: 'Código inválido ou expirado. Verifique o código e tente novamente.' },
    { status: 401 },
  )

export async function POST(request: Request) {
  if (!allowRequest(`login-code:${clientIp(request)}`, 12, 5 * 60 * 1000)) {
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: 'Muitas tentativas. Tente novamente dentro de alguns minutos.' },
      { status: 429 },
    )
  }

  const body = (await request.json().catch(() => null)) as { identifier?: unknown; code?: unknown } | null
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim().slice(0, 200) : ''
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : ''
  if (!identifier) {
    return NextResponse.json({ code: 'auth/missing-identifier', message: 'Escreva o seu email ou nome de utilizador.' }, { status: 400 })
  }
  if (code.length !== 6) {
    return NextResponse.json({ code: 'auth/invalid-code', message: 'Introduza o código de 6 dígitos.' }, { status: 400 })
  }

  const resolved = await resolveEmail(identifier)
  if (!resolved.email || !resolved.uid) return invalid()

  const record = await readTotpRecord(resolved.uid)
  if (!record?.enabled) return invalid()

  const now = Date.now()
  if (record.lockedUntil > now) {
    const minutes = Math.max(1, Math.ceil((record.lockedUntil - now) / 60_000))
    return NextResponse.json(
      { code: 'auth/too-many-requests', message: `Demasiadas tentativas. Tente novamente dentro de ${minutes} minuto(s).` },
      { status: 429 },
    )
  }

  const secret = decryptTotpSecret(record.secret)
  if (!secret) return invalid()

  const result = verifyTotp(secret, code, { afterStep: record.lastStep })
  if (!result.ok || result.step === undefined) {
    const expiredLock = record.lockedUntil > 0 && record.lockedUntil <= now
    const failed = (expiredLock ? 0 : record.failed) + 1
    const lockedUntil = failed >= MAX_FAILURES ? now + LOCK_MS : 0
    await writeTotpRecord(resolved.uid, {
      ...record,
      failed: lockedUntil ? 0 : failed,
      lockedUntil,
      updatedAt: now,
    }).catch(() => undefined)
    if (lockedUntil) {
      return NextResponse.json(
        { code: 'auth/too-many-requests', message: 'Demasiadas tentativas falhadas. Tente novamente dentro de 10 minutos.' },
        { status: 429 },
      )
    }
    return invalid()
  }

  await writeTotpRecord(resolved.uid, {
    ...record,
    lastStep: result.step,
    failed: 0,
    lockedUntil: 0,
    updatedAt: now,
  }).catch(() => undefined)

  // A valid one-time code stands in for the password: mint a magic-link token for this
  // account and exchange it for a regular session, exactly like password sign-in.
  const admin = createAdminClient()
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: resolved.email })
  const tokenHash = link?.properties?.hashed_token
  if (linkError || !tokenHash) {
    return NextResponse.json({ message: 'Não foi possível iniciar sessão. Tente novamente.' }, { status: 500 })
  }

  const { data: verified, error: verifyError } = await createPasswordClient().auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  })
  if (verifyError || !verified.session) {
    return NextResponse.json({ message: 'Não foi possível iniciar sessão. Tente novamente.' }, { status: 500 })
  }

  return NextResponse.json({
    access_token: verified.session.access_token,
    refresh_token: verified.session.refresh_token,
  })
}
