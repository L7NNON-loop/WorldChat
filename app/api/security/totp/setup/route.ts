import { NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { bearerUser } from '@/lib/server/auth-helpers'
import { encryptTotpSecret, generateTotpSecret, totpUri } from '@/lib/server/totp'
import { readTotpRecord, writeTotpRecord } from '@/lib/server/totp-store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const user = await bearerUser(request)
  if (!user) return NextResponse.json({ message: 'Sessão inválida.' }, { status: 401 })

  const existing = await readTotpRecord(user.id)
  if (existing?.enabled) {
    return NextResponse.json(
      { code: 'totp/already-enabled', message: 'O código de acesso rápido já está ativo nesta conta.' },
      { status: 409 },
    )
  }

  const account = user.email || user.id
  const secret = generateTotpSecret()
  const uri = totpUri(account, secret)
  const now = Date.now()
  try {
    await writeTotpRecord(user.id, {
      secret: encryptTotpSecret(secret),
      enabled: false,
      lastStep: null,
      failed: 0,
      lockedUntil: 0,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    })
  } catch {
    return NextResponse.json({ message: 'Não foi possível guardar a configuração de segurança.' }, { status: 500 })
  }

  const qr = await QRCode.toDataURL(uri, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 260,
    color: { dark: '#0a0a0a', light: '#ffffff' },
  })

  return NextResponse.json({ account, secret, otpauthUri: uri, qr })
}
