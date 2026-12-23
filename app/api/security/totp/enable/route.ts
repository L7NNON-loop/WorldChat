import { NextResponse } from 'next/server'
import { bearerUser } from '@/lib/server/auth-helpers'
import { allowRequest, clientIp } from '@/lib/server/rate-limit'
import { decryptTotpSecret, verifyTotp } from '@/lib/server/totp'
import { readTotpRecord, writeTotpRecord } from '@/lib/server/totp-store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })
  if (!allowRequest(`totp-enable:${user.id}:${clientIp(request)}`, 10, 5 * 60 * 1000)) {
    return NextResponse.json({ message: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 })
  }

  const body = (await request.json().catch(() => null)) as { code?: unknown } | null
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '').slice(0, 6) : ''
  if (code.length !== 6) {
    return NextResponse.json({ message: 'Introduza o código de 6 dígitos da aplicação de autenticação.' }, { status: 400 })
  }

  const record = await readTotpRecord(user.id)
  if (!record) return NextResponse.json({ message: 'Inicie primeiro a configuração do código de acesso.' }, { status: 400 })
  if (record.enabled) return NextResponse.json({ message: 'O código de acesso rápido já está ativo.' }, { status: 409 })

  const secret = decryptTotpSecret(record.secret)
  if (!secret) return NextResponse.json({ message: 'Reinicie a configuração do código de acesso.' }, { status: 400 })

  const result = verifyTotp(secret, code)
  if (!result.ok || result.step === undefined) {
    return NextResponse.json(
      { code: 'totp/invalid-code', message: 'Código inválido. Verifique a hora do dispositivo e tente novamente.' },
      { status: 400 },
    )
  }

  const now = Date.now()
  try {
    await writeTotpRecord(user.id, {
      ...record,
      enabled: true,
      lastStep: result.step,
      failed: 0,
      lockedUntil: 0,
      updatedAt: now,
    })
  } catch {
    return NextResponse.json({ message: 'Não foi possível ativar o código de acesso.' }, { status: 500 })
  }
  return NextResponse.json({ enabled: true })
}
