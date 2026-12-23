import { NextResponse } from 'next/server'
import { bearerUser } from '@/lib/server/auth-helpers'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { decryptTotpSecret, verifyTotp } from '@/lib/server/totp'
import { deleteTotpRecord, readTotpRecord } from '@/lib/server/totp-store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })
  if (!allowRequest(`totp-disable:${user.id}:${clientIp(request)}`, 10, 5 * 60 * 1000)) {
    return NextResponse.json({ message: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : ''
  if (code.length !== 6) {
    return NextResponse.json({ message: 'Introduza o código de 6 dígitos da aplicação de autenticação.' }, { status: 400 })
  }

  const record = await readTotpRecord(user.id)
  if (!record?.enabled) return NextResponse.json({ message: 'O código de acesso rápido não está ativo.' }, { status: 400 })

  const secret = decryptTotpSecret(record.secret)
  if (!secret) {
    await deleteTotpRecord(user.id)
    return NextResponse.json({ enabled: false })
  }

  const result = verifyTotp(secret, code, { afterStep: record.lastStep })
  if (!result.ok) {
    return NextResponse.json(
      { code: 'totp/invalid-code', message: 'Código inválido. Introduza o código atual da aplicação.' },
      { status: 400 },
    )
  }

  await deleteTotpRecord(user.id)
  return NextResponse.json({ enabled: false })
}
